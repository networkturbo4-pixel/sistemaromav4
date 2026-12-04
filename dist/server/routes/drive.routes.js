"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureDriveConfigForTenant = ensureDriveConfigForTenant;
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const stream_1 = require("stream");
const googleapis_1 = require("googleapis");
const auth_1 = require("../middleware/auth");
const db_1 = require("../db");
const googleDriveService_1 = require("../services/googleDriveService");
const notificationService_1 = require("../services/notificationService");
const router = (0, express_1.Router)();
const upload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 100 * 1024 * 1024 }, // 100MB límite para upload directo por servidor; archivos mayores usan resumable directo
});
// =============================================================================
// 1. ESTADO DE CONEXIÓN Y CONFIGURACIÓN DINÁMICA DE GOOGLE DRIVE (CACHE ULTRA-RÁPIDO)
// =============================================================================
let cachedConfigHash = '';
let cachedStatus = null;
let lastStatusFetchTime = 0;
const lastFullSyncTimeByTenant = new Map();
const activeSyncPromiseByTenant = new Map();
/**
 * Resuelve la configuración de Google Drive usando UNA sola integración global de API
 * (las credenciales maestras configuradas en el tenant principal o en .env) combinada
 * con la carpeta raíz (`rootFolderId`) asignada específicamente a cada tenant.
 */
async function ensureDriveConfigForTenant(tenantId) {
    try {
        const tenant = tenantId ? await db_1.db.getTenantById(tenantId) : null;
        const ownCfg = tenant?.driveConfig;
        // 1. Buscar credenciales maestras globales (del propio tenant o del primer tenant que tenga Drive conectado)
        let masterAuthCfg = ownCfg && ownCfg.authType && ownCfg.authType !== 'none' ? ownCfg : undefined;
        if (!masterAuthCfg) {
            const allTenants = await db_1.db.getAllTenants();
            const masterTenant = allTenants.find((t) => t.driveConfig && t.driveConfig.authType && t.driveConfig.authType !== 'none');
            masterAuthCfg = masterTenant?.driveConfig;
        }
        // 2. Combinar credenciales globales + carpeta raíz específica del tenant actual
        const effectiveRootFolderId = ownCfg?.rootFolderId || masterAuthCfg?.rootFolderId || googleDriveService_1.googleDriveService.getRootFolderId() || '';
        const effectiveRootFolderName = ownCfg?.rootFolderName || masterAuthCfg?.rootFolderName || '';
        if (masterAuthCfg) {
            const mergedCfg = {
                ...masterAuthCfg,
                rootFolderId: effectiveRootFolderId,
                rootFolderName: effectiveRootFolderName,
            };
            const hash = `${mergedCfg.authType}:${mergedCfg.clientId || ''}:${mergedCfg.refreshToken || ''}:${mergedCfg.rootFolderId || ''}:${mergedCfg.serviceAccountEmail || ''}`;
            if (!googleDriveService_1.googleDriveService.isReady() || cachedConfigHash !== hash) {
                cachedConfigHash = hash;
                const status = await googleDriveService_1.googleDriveService.testAndApplyConfig(mergedCfg, true);
                cachedStatus = status;
                lastStatusFetchTime = Date.now();
            }
        }
        else if (effectiveRootFolderId && googleDriveService_1.googleDriveService.isReady()) {
            // Caso .env global sin tenant maestro en DB: actualizar solo el rootFolderId en el cliente activo
            const envHash = `env:::${effectiveRootFolderId}`;
            if (cachedConfigHash !== envHash) {
                cachedConfigHash = envHash;
                const status = await googleDriveService_1.googleDriveService.testAndApplyConfig({ authType: 'env', rootFolderId: effectiveRootFolderId, rootFolderName: effectiveRootFolderName }, true);
                cachedStatus = status;
                lastStatusFetchTime = Date.now();
            }
        }
    }
    catch (err) {
        // Continuar y dejar que cada ruta maneje su respuesta
    }
}
async function ensureDriveConfig(req) {
    return ensureDriveConfigForTenant(req.auth?.tenant?.id);
}
async function getCachedStatus(req, force = false) {
    const prevHash = cachedConfigHash;
    await ensureDriveConfig(req);
    const now = Date.now();
    if (!force && cachedStatus && cachedConfigHash === prevHash && now - lastStatusFetchTime < 60000) {
        return cachedStatus;
    }
    if (!googleDriveService_1.googleDriveService.isReady()) {
        return {
            configured: false,
            connected: false,
            authType: 'none',
            error: 'Google Drive no configurado',
        };
    }
    cachedStatus = await googleDriveService_1.googleDriveService.checkConnection();
    lastStatusFetchTime = now;
    return cachedStatus;
}
// Sincronización compartida (deduplicada por tenant) con Google Drive en segundo plano
async function runSharedGoogleSync(tenantId, force = false) {
    await ensureDriveConfigForTenant(tenantId);
    const now = Date.now();
    const lastSync = lastFullSyncTimeByTenant.get(tenantId) || 0;
    if (!force && now - lastSync < 60000) {
        return;
    }
    if (!googleDriveService_1.googleDriveService.isReady())
        return;
    let activePromise = activeSyncPromiseByTenant.get(tenantId);
    if (!activePromise) {
        activePromise = googleDriveService_1.googleDriveService.getActiveItemsInRoot().finally(() => {
            activeSyncPromiseByTenant.delete(tenantId);
            lastFullSyncTimeByTenant.set(tenantId, Date.now());
        });
        activeSyncPromiseByTenant.set(tenantId, activePromise);
    }
    try {
        const { synced, activeFileIds, activeFolderIds, newFiles, newFolders } = await activePromise;
        if (!synced)
            return;
        // Sincronizar archivos locales
        const localFiles = await db_1.db.getDriveFiles(tenantId);
        const localFileGoogleIds = new Set(localFiles.map((f) => f.googleFileId));
        for (const file of localFiles) {
            if (file.googleFileId && !activeFileIds.has(file.googleFileId)) {
                await db_1.db.deleteDriveFile(file.id, tenantId);
            }
        }
        const rootFolderId = googleDriveService_1.googleDriveService.getRootFolderId() || '';
        const currentFolders = await db_1.db.getDriveFolders(tenantId);
        const tenantFolderGoogleIds = new Set([
            rootFolderId,
            ...currentFolders.map((f) => f.googleFolderId),
        ]);
        if (Array.isArray(newFiles)) {
            for (const gFile of newFiles) {
                if (!gFile.id)
                    continue;
                const parentId = gFile.parents?.[0] || '';
                if (rootFolderId && (!parentId || !tenantFolderGoogleIds.has(parentId)))
                    continue;
                const width = gFile.imageMediaMetadata?.width || gFile.videoMediaMetadata?.width;
                const height = gFile.imageMediaMetadata?.height || gFile.videoMediaMetadata?.height;
                const durationMillis = gFile.videoMediaMetadata?.durationMillis;
                if (!localFileGoogleIds.has(gFile.id)) {
                    await db_1.db.createDriveFile({
                        tenantId,
                        googleFileId: gFile.id,
                        name: gFile.name || 'archivo_drive',
                        mimeType: gFile.mimeType || 'application/octet-stream',
                        size: Number(gFile.size) || 0,
                        webViewLink: gFile.webViewLink || '',
                        webContentLink: gFile.webContentLink || '',
                        thumbnailLink: gFile.thumbnailLink || '',
                        parentFolderId: parentId,
                        category: 'general',
                        starred: Boolean(gFile.starred),
                        width: width ? Number(width) : undefined,
                        height: height ? Number(height) : undefined,
                        durationMillis: durationMillis ? Number(durationMillis) : undefined,
                        createdBy: 'Google Drive Sync',
                    });
                }
            }
        }
        // Sincronizar carpetas
        const currentLocalFolders = await db_1.db.getDriveFolders(tenantId);
        const localGoogleIdMap = new Map();
        for (const lf of currentLocalFolders) {
            localGoogleIdMap.set(lf.googleFolderId, lf);
            if (!activeFolderIds.has(lf.googleFolderId)) {
                await db_1.db.deleteDriveFolder(lf.googleFolderId, tenantId);
            }
        }
        const validParentIds = new Set([rootFolderId, ...Array.from(localGoogleIdMap.keys())]);
        for (let pass = 0; pass < 3; pass++) {
            let addedInPass = false;
            for (const gFolder of newFolders) {
                if (!localGoogleIdMap.has(gFolder.id)) {
                    if (gFolder.id === rootFolderId)
                        continue;
                    const parentId = gFolder.parents?.[0] || '';
                    if (rootFolderId && (!parentId || !validParentIds.has(parentId)))
                        continue;
                    const created = await db_1.db.createDriveFolder({
                        tenantId,
                        googleFolderId: gFolder.id,
                        name: gFolder.name || 'Carpeta de Drive',
                        parentGoogleFolderId: parentId,
                        folderType: 'custom',
                        color: gFolder.folderColorRgb || '',
                        starred: Boolean(gFolder.starred),
                        webViewLink: gFolder.webViewLink || '',
                    });
                    localGoogleIdMap.set(gFolder.id, created);
                    validParentIds.add(gFolder.id);
                    addedInPass = true;
                }
            }
            if (!addedInPass)
                break;
        }
    }
    catch (err) {
        console.warn('[Sync Background Warning]:', err.message);
    }
}
router.get('/status', auth_1.requireAuth, async (req, res) => {
    try {
        const force = req.query.force === 'true';
        const status = await getCachedStatus(req, force);
        res.json(status);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
router.get('/config', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.settings'), async (req, res) => {
    try {
        const tenant = await db_1.db.getTenantById(req.auth.tenant.id);
        const driveConfig = tenant?.driveConfig || { authType: 'none' };
        // Enmascarar claves privadas para que no viajen en texto plano al frontend
        const maskedConfig = {
            ...driveConfig,
            privateKey: driveConfig.privateKey ? '••••••••••••••••' : '',
            clientSecret: driveConfig.clientSecret ? '••••••••••••••••' : '',
            serviceAccountJson: driveConfig.serviceAccountJson ? '{"type":"service_account",... [CONFIGURADO]}' : '',
        };
        const status = await googleDriveService_1.googleDriveService.checkConnection();
        res.json({
            config: maskedConfig,
            status,
        });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
router.post('/config/test', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.settings'), async (req, res) => {
    try {
        const testResult = await googleDriveService_1.googleDriveService.testAndApplyConfig(req.body, false);
        res.json(testResult);
    }
    catch (err) {
        res.status(400).json({ error: err.message });
    }
});
router.post('/config', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.settings'), async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const bodyConfig = req.body;
        // Si viene enmascarado y el tenant ya tenía la clave guardada, conservar la anterior
        const existingTenant = await db_1.db.getTenantById(tenantId);
        const prevConfig = (existingTenant?.driveConfig || {});
        let resolvedPrivateKey = bodyConfig.privateKey;
        if (resolvedPrivateKey === '••••••••••••••••' || !resolvedPrivateKey) {
            resolvedPrivateKey = prevConfig.privateKey || '';
        }
        let resolvedClientSecret = bodyConfig.clientSecret;
        if (resolvedClientSecret === '••••••••••••••••' || !resolvedClientSecret) {
            resolvedClientSecret = prevConfig.clientSecret || '';
        }
        let resolvedJson = bodyConfig.serviceAccountJson;
        if (resolvedJson && resolvedJson.includes('[CONFIGURADO]')) {
            resolvedJson = prevConfig.serviceAccountJson || '';
        }
        // Si es JSON de Service Account, autocompletar email y privateKey si faltan
        let serviceAccountEmail = bodyConfig.serviceAccountEmail || prevConfig.serviceAccountEmail;
        if (bodyConfig.authType === 'service_account_json' && resolvedJson) {
            try {
                const parsed = JSON.parse(resolvedJson);
                if (parsed.client_email)
                    serviceAccountEmail = parsed.client_email;
                if (parsed.private_key && (!resolvedPrivateKey || resolvedPrivateKey === '••••••••••••••••')) {
                    resolvedPrivateKey = parsed.private_key;
                }
            }
            catch { }
        }
        const finalConfigToTest = {
            ...bodyConfig,
            serviceAccountEmail,
            privateKey: resolvedPrivateKey,
            clientSecret: resolvedClientSecret,
            serviceAccountJson: resolvedJson,
        };
        // 1. Probar y aplicar la configuración con Google Drive
        let result = { connected: false, configured: false, authType: bodyConfig.authType, error: '' };
        try {
            result = await googleDriveService_1.googleDriveService.testAndApplyConfig(finalConfigToTest, true);
        }
        catch (testErr) {
            result = {
                connected: false,
                configured: true,
                authType: bodyConfig.authType,
                error: testErr.message || 'Error al validar con Google',
            };
        }
        // 2. SIEMPRE GUARDAR EN LA BASE DE DATOS DEL TENANT PARA NO PERDER DATOS AL RECARGAR
        const updatedTenant = await db_1.db.updateTenantDriveConfig(tenantId, {
            ...finalConfigToTest,
            rootFolderName: result.rootFolderName || finalConfigToTest.rootFolderName || 'Mi Unidad',
        });
        if (!result.connected) {
            return res.json({
                success: true,
                warning: true,
                message: 'Configuración guardada en el sistema, pero Google Drive reportó un detalle de conexión.',
                error: result.error || 'Credenciales guardadas. Revisa los permisos o activa la API en Google Cloud.',
                status: result,
                tenant: updatedTenant,
            });
        }
        res.json({
            success: true,
            status: result,
            message: '¡Configuración de Google Drive guardada y conectada con éxito!',
            tenant: updatedTenant,
        });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// =============================================================================
// 1.1 AUTORIZACIÓN AUTOMÁTICA OAUTH 2.0 (1 CLIC)
// =============================================================================
router.get('/oauth/authorize', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.settings'), async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const tenant = await db_1.db.getTenantById(tenantId);
        const prevConfig = (tenant?.driveConfig || {});
        const clientId = req.query.clientId?.trim() || prevConfig.clientId;
        const clientSecret = req.query.clientSecret?.trim() || prevConfig.clientSecret;
        if (!clientId || !clientSecret) {
            res.status(400).json({ error: 'Debes ingresar Client ID y Client Secret antes de autorizar.' });
            return;
        }
        await db_1.db.updateTenantDriveConfig(tenantId, {
            ...prevConfig,
            clientId,
            clientSecret,
        });
        const host = req.get('x-forwarded-host') || req.get('host') || 'localhost:5173';
        const protocol = req.protocol || 'http';
        const frontendOrigin = req.query.origin?.trim() || `${protocol}://${host}`;
        const redirectUri = req.query.redirectUri?.trim() || `${frontendOrigin}/api/drive/oauth/callback`;
        const oauth2Client = new googleapis_1.google.auth.OAuth2(clientId, clientSecret, redirectUri);
        const stateObj = {
            tenantId,
            redirectUri,
            frontendOrigin,
        };
        const state = Buffer.from(JSON.stringify(stateObj)).toString('base64');
        const authUrl = oauth2Client.generateAuthUrl({
            access_type: 'offline',
            prompt: 'consent',
            scope: [
                'https://www.googleapis.com/auth/drive',
                'https://www.googleapis.com/auth/userinfo.email',
            ],
            state,
        });
        res.json({ authUrl, redirectUri });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
router.get('/oauth/callback', async (req, res) => {
    let fallbackOrigin = 'http://localhost:5173';
    try {
        const { code, state, error } = req.query;
        let parsedState = {};
        if (state) {
            try {
                parsedState = JSON.parse(Buffer.from(String(state), 'base64').toString('utf8'));
                if (parsedState.frontendOrigin)
                    fallbackOrigin = parsedState.frontendOrigin;
            }
            catch { }
        }
        if (error) {
            const errMsg = `Google denegó el acceso: ${String(error)}`;
            return res.send(`
        <!DOCTYPE html>
        <html><body style="font-family:sans-serif;text-align:center;padding:50px;background:#fff1f2;color:#9f1239;">
          <h2>Acceso Denegado</h2>
          <p>${errMsg}</p>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'ROMA_GOOGLE_OAUTH_ERROR', error: '${errMsg}' }, '*');
              setTimeout(() => window.close(), 3000);
            } else {
              window.location.href = '${fallbackOrigin}/?module=settings&tab=drive&oauth=error&msg=' + encodeURIComponent('${errMsg}');
            }
          </script>
        </body></html>
      `);
        }
        if (!code || !state) {
            return res.redirect(`${fallbackOrigin}/?module=settings&tab=drive&oauth=error&msg=Faltan_parametros`);
        }
        const { tenantId, redirectUri } = parsedState;
        if (!tenantId) {
            return res.redirect(`${fallbackOrigin}/?module=settings&tab=drive&oauth=error&msg=Tenant_no_identificado`);
        }
        const tenant = await db_1.db.getTenantById(tenantId);
        if (!tenant || !tenant.driveConfig?.clientId || !tenant.driveConfig?.clientSecret) {
            return res.redirect(`${fallbackOrigin}/?module=settings&tab=drive&oauth=error&msg=Credenciales_no_encontradas`);
        }
        const oauth2Client = new googleapis_1.google.auth.OAuth2(tenant.driveConfig.clientId, tenant.driveConfig.clientSecret, redirectUri);
        const { tokens } = await oauth2Client.getToken(String(code));
        const refreshToken = tokens.refresh_token || tenant.driveConfig.refreshToken;
        if (!refreshToken) {
            const tokenErr = 'Google no devolvió un Refresh Token. Revoca los permisos en myaccount.google.com/permissions y vuelve a intentarlo.';
            return res.send(`
        <!DOCTYPE html>
        <html><body style="font-family:sans-serif;text-align:center;padding:50px;background:#fff1f2;color:#9f1239;">
          <h2>Atención</h2>
          <p>${tokenErr}</p>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'ROMA_GOOGLE_OAUTH_ERROR', error: '${tokenErr}' }, '*');
              setTimeout(() => window.close(), 3500);
            } else {
              window.location.href = '${fallbackOrigin}/?module=settings&tab=drive&oauth=error&msg=' + encodeURIComponent('${tokenErr}');
            }
          </script>
        </body></html>
      `);
        }
        oauth2Client.setCredentials(tokens);
        let userEmail = 'Cuenta Google Conectada';
        try {
            const oauth2 = googleapis_1.google.oauth2({ version: 'v2', auth: oauth2Client });
            const userinfo = await oauth2.userinfo.get();
            if (userinfo.data?.email) {
                userEmail = userinfo.data.email;
            }
        }
        catch { }
        await db_1.db.updateTenantDriveConfig(tenantId, {
            ...tenant.driveConfig,
            authType: 'oauth2',
            refreshToken,
            serviceAccountEmail: userEmail,
        });
        await googleDriveService_1.googleDriveService.testAndApplyConfig({
            authType: 'oauth2',
            clientId: tenant.driveConfig.clientId,
            clientSecret: tenant.driveConfig.clientSecret,
            refreshToken,
            rootFolderId: tenant.driveConfig.rootFolderId,
        }, true);
        return res.send(`
      <!DOCTYPE html>
      <html>
      <head><title>Conexión Exitosa</title><meta charset="UTF-8" /></head>
      <body style="font-family:sans-serif;text-align:center;padding:40px;background:#f0fdf4;color:#166534;">
        <h2 style="margin-bottom:8px;font-size:20px;font-weight:bold;">¡Google Drive Conectado con Éxito!</h2>
        <p style="font-size:14px;color:#15803d;margin-top:0;">Cuenta vinculada: <strong>${userEmail}</strong></p>
        <p style="font-size:12px;color:#4ade80;margin-top:16px;">Cerrando esta ventana y actualizando el sistema...</p>
        <script>
          try {
            if (window.opener) {
              window.opener.postMessage({ type: 'ROMA_GOOGLE_OAUTH_SUCCESS', email: '${userEmail}' }, '*');
              setTimeout(() => window.close(), 800);
            } else {
              window.location.href = '${fallbackOrigin}/?module=settings&tab=drive&oauth=success&email=' + encodeURIComponent('${userEmail}');
            }
          } catch(e) {
            window.location.href = '${fallbackOrigin}/?module=settings&tab=drive&oauth=success&email=' + encodeURIComponent('${userEmail}');
          }
        </script>
      </body>
      </html>
    `);
    }
    catch (err) {
        console.error('[OAuth Callback Error]:', err);
        return res.send(`
      <!DOCTYPE html>
      <html><body style="font-family:sans-serif;text-align:center;padding:50px;background:#fff1f2;color:#9f1239;">
        <h2>Error al conectar con Google</h2>
        <p>${err.message || 'Error en autenticación'}</p>
        <script>
          if (window.opener) {
            window.opener.postMessage({ type: 'ROMA_GOOGLE_OAUTH_ERROR', error: '${err.message || 'Error en autenticación'}' }, '*');
            setTimeout(() => window.close(), 3500);
          } else {
            window.location.href = '${fallbackOrigin}/?module=settings&tab=drive&oauth=error&msg=' + encodeURIComponent('${err.message || 'Error en autenticacion'}');
          }
        </script>
      </body></html>
    `);
    }
});
// =============================================================================
// 1B. EXPLORADOR GLOBAL DE GOOGLE DRIVE SOLO PARA ADMINISTRADORES DE TENANTS
//     Permite elegir o crear carpetas en "Mi Unidad" (fuera de la carpeta actual)
// =============================================================================
router.get('/admin/browse', auth_1.requireAuth, (0, auth_1.requirePermission)('settings.tenants.manage'), async (req, res) => {
    try {
        await ensureDriveConfig(req);
        if (!googleDriveService_1.googleDriveService.isReady()) {
            res.status(503).json({ error: 'Google Drive no está configurado en el servidor.' });
            return;
        }
        const parentId = String(req.query.parentId || 'root').trim() || 'root';
        const folders = await googleDriveService_1.googleDriveService.listFoldersInParent(parentId);
        res.json({ folders, parentId });
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Error al listar carpetas de Google Drive.' });
    }
});
router.post('/admin/folders', auth_1.requireAuth, (0, auth_1.requirePermission)('settings.tenants.manage'), async (req, res) => {
    try {
        const { name, parentFolderId } = req.body;
        if (!name || !String(name).trim()) {
            res.status(400).json({ error: 'El nombre de la carpeta es obligatorio.' });
            return;
        }
        await ensureDriveConfig(req);
        if (!googleDriveService_1.googleDriveService.isReady()) {
            res.status(503).json({ error: 'Google Drive no está configurado en el servidor.' });
            return;
        }
        const targetParent = String(parentFolderId || 'root').trim() || 'root';
        const created = await googleDriveService_1.googleDriveService.createFolder(String(name).trim(), targetParent);
        res.status(201).json({
            folder: {
                id: created.id,
                name: created.name,
                webViewLink: created.webViewLink || `https://drive.google.com/drive/folders/${created.id}`,
            },
        });
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Error al crear carpeta en Google Drive.' });
    }
});
// =============================================================================
// 2. LISTAR ARCHIVOS REGISTRADOS (CON SINCRONIZACIÓN BIDIRECCIONAL)
// =============================================================================
router.get('/files', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const { clientId, serviceOrderId, folderId, search, category } = req.query;
        await ensureDriveConfig(req);
        // Sincronización inteligente no bloqueante: responde en <5ms desde BD local
        const forceSync = req.query.sync === 'true';
        if (forceSync) {
            await runSharedGoogleSync(tenantId, true);
        }
        else {
            runSharedGoogleSync(tenantId, false).catch(() => { });
        }
        const files = await db_1.db.getDriveFiles(tenantId, {
            clientId,
            serviceOrderId,
            folderId,
            search,
            category,
        });
        res.json({ files });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// =============================================================================
// 3. INICIAR SESIÓN DE RESUMABLE UPLOAD (DIRECTO A GOOGLE DRIVE - 300MB A 1GB+)
// =============================================================================
router.post('/upload-session', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.upload'), async (req, res) => {
    try {
        const { fileName, mimeType, fileSize, parentFolderId, replaceFileId } = req.body;
        if (!fileName || !fileSize) {
            res.status(400).json({ error: 'fileName y fileSize son obligatorios.' });
            return;
        }
        await ensureDriveConfig(req);
        if (!googleDriveService_1.googleDriveService.isReady()) {
            res.status(503).json({
                error: 'Google Drive no está configurado o conectado en este espacio de trabajo. Configura las credenciales en Configuración > Google Drive & APIs.',
            });
            return;
        }
        const clientOrigin = req.get('origin') ||
            req.get('referer')?.replace(/\/$/, '') ||
            'http://localhost:5173';
        const session = await googleDriveService_1.googleDriveService.initiateResumableUpload({
            fileName: fileName.trim(),
            mimeType: mimeType || 'application/octet-stream',
            fileSize: Number(fileSize),
            parentFolderId,
            replaceFileId,
            origin: clientOrigin,
        });
        res.json({
            uploadUrl: session.uploadUrl,
            parentFolderId: session.parentFolderId,
        });
    }
    catch (err) {
        const isQuotaOrClient = err.message?.includes('cuota') ||
            err.message?.includes('quota') ||
            err.message?.includes('OAuth') ||
            err.message?.includes('permiso');
        res.status(isQuotaOrClient ? 403 : 500).json({ error: err.message });
    }
});
// =============================================================================
// 4. REGISTRAR ARCHIVO TRAS SUBIDA DIRECTA EXITOSA
// =============================================================================
router.post('/register-file', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.upload'), async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const { googleFileId, name, mimeType, size, parentFolderId, parentFolderName, clientId, clientName, serviceOrderId, serviceOrderCode, category, width, height, durationMillis, } = req.body;
        if (!googleFileId) {
            res.status(400).json({ error: 'googleFileId es obligatorio.' });
            return;
        }
        // Obtener metadatos oficiales y enlaces de visualización desde Google Drive si es posible
        let webViewLink = req.body.webViewLink || '';
        let webContentLink = req.body.webContentLink || '';
        let thumbnailLink = req.body.thumbnailLink || '';
        let actualSize = Number(size) || 0;
        let actualName = name;
        let actualMime = mimeType;
        let resolvedWidth = width ? Number(width) : undefined;
        let resolvedHeight = height ? Number(height) : undefined;
        let resolvedDuration = durationMillis ? Number(durationMillis) : undefined;
        if (googleDriveService_1.googleDriveService.isReady()) {
            try {
                // Asignar permiso de lectura pública para previsualización inmediata
                await googleDriveService_1.googleDriveService.makePubliclyReadable(googleFileId);
                const meta = await googleDriveService_1.googleDriveService.getFileMetadata(googleFileId);
                if (meta) {
                    webViewLink = meta.webViewLink || webViewLink;
                    webContentLink = meta.webContentLink || webContentLink;
                    thumbnailLink = meta.thumbnailLink || thumbnailLink;
                    actualSize = Number(meta.size) || actualSize;
                    actualName = meta.name || actualName;
                    actualMime = meta.mimeType || actualMime;
                    if (!resolvedWidth && (meta.imageMediaMetadata?.width || meta.videoMediaMetadata?.width)) {
                        resolvedWidth = Number(meta.imageMediaMetadata?.width || meta.videoMediaMetadata?.width);
                    }
                    if (!resolvedHeight && (meta.imageMediaMetadata?.height || meta.videoMediaMetadata?.height)) {
                        resolvedHeight = Number(meta.imageMediaMetadata?.height || meta.videoMediaMetadata?.height);
                    }
                    if (!resolvedDuration && meta.videoMediaMetadata?.durationMillis) {
                        resolvedDuration = Number(meta.videoMediaMetadata.durationMillis);
                    }
                }
            }
            catch (e) {
                console.warn('[Drive Register] No se pudieron sincronizar metadatos adicionales:', e.message);
            }
        }
        // Resolver nombres de cliente u orden de servicio si no se enviaron
        let resolvedClientName = clientName || '';
        if (clientId && !resolvedClientName) {
            const client = await db_1.db.getClientById(clientId, tenantId);
            if (client)
                resolvedClientName = client.name;
        }
        let resolvedSOCode = serviceOrderCode || '';
        if (serviceOrderId && !resolvedSOCode) {
            const order = await db_1.db.getServiceOrderById(serviceOrderId, tenantId);
            if (order)
                resolvedSOCode = order.code;
        }
        const created = await db_1.db.createDriveFile({
            tenantId,
            googleFileId,
            name: actualName || 'archivo_sin_nombre',
            mimeType: actualMime || 'application/octet-stream',
            size: actualSize,
            webViewLink,
            webContentLink,
            thumbnailLink,
            parentFolderId: parentFolderId || '',
            parentFolderName: parentFolderName || '',
            clientId: clientId || '',
            clientName: resolvedClientName,
            serviceOrderId: serviceOrderId || '',
            serviceOrderCode: resolvedSOCode,
            category: category || 'general',
            width: resolvedWidth,
            height: resolvedHeight,
            durationMillis: resolvedDuration,
            createdBy: req.auth.user.name,
        });
        (0, notificationService_1.notifyEvent)({
            tenantId,
            module: 'drive',
            type: 'info',
            title: 'Nuevo archivo en Drive',
            message: `Se subió el archivo "${created.name}"`,
            entityId: created.id,
            link: '/?module=drive',
            actorUserId: req.auth.user.id,
            actorUserName: req.auth.user.name,
        }).catch(() => { });
        res.status(201).json({ file: created });
    }
    catch (err) {
        const isQuotaOrClient = err.message?.includes('cuota') ||
            err.message?.includes('quota') ||
            err.message?.includes('OAuth') ||
            err.message?.includes('permiso');
        res.status(isQuotaOrClient ? 403 : 500).json({ error: err.message });
    }
});
// =============================================================================
// 5. SUBIDA POR STREAMING EN EL SERVIDOR (FALLBACK MULTIPART)
// =============================================================================
router.post('/upload-stream', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.upload'), upload.single('file'), async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const file = req.file;
        if (!file) {
            res.status(400).json({ error: 'No se envió ningún archivo en la petición.' });
            return;
        }
        await ensureDriveConfig(req);
        if (!googleDriveService_1.googleDriveService.isReady()) {
            res.status(503).json({ error: 'Google Drive no está configurado o conectado en este espacio de trabajo.' });
            return;
        }
        const parentFolderId = req.body.parentFolderId;
        const parentFolderName = req.body.parentFolderName;
        const clientId = req.body.clientId;
        const clientName = req.body.clientName;
        const serviceOrderId = req.body.serviceOrderId;
        const serviceOrderCode = req.body.serviceOrderCode;
        const category = req.body.category;
        const replaceFileId = req.body.replaceFileId;
        const width = req.body.width ? Number(req.body.width) : undefined;
        const height = req.body.height ? Number(req.body.height) : undefined;
        const durationMillis = req.body.durationMillis ? Number(req.body.durationMillis) : undefined;
        const readableStream = new stream_1.Readable();
        readableStream.push(file.buffer);
        readableStream.push(null);
        const driveRes = await googleDriveService_1.googleDriveService.uploadStream({
            fileName: Buffer.from(file.originalname, 'latin1').toString('utf8'),
            mimeType: file.mimetype,
            stream: readableStream,
            parentFolderId,
            replaceFileId,
        });
        // Resolver nombres
        let resolvedClientName = clientName || '';
        if (clientId && !resolvedClientName) {
            const client = await db_1.db.getClientById(clientId, tenantId);
            if (client)
                resolvedClientName = client.name;
        }
        let resolvedSOCode = serviceOrderCode || '';
        if (serviceOrderId && !resolvedSOCode) {
            const order = await db_1.db.getServiceOrderById(serviceOrderId, tenantId);
            if (order)
                resolvedSOCode = order.code;
        }
        const resolvedW = width || driveRes.imageMediaMetadata?.width || driveRes.videoMediaMetadata?.width;
        const resolvedH = height || driveRes.imageMediaMetadata?.height || driveRes.videoMediaMetadata?.height;
        const resolvedDur = durationMillis || driveRes.videoMediaMetadata?.durationMillis;
        const created = await db_1.db.createDriveFile({
            tenantId,
            googleFileId: driveRes.id,
            name: driveRes.name,
            mimeType: driveRes.mimeType || file.mimetype,
            size: Number(driveRes.size) || file.size,
            webViewLink: driveRes.webViewLink || '',
            webContentLink: driveRes.webContentLink || '',
            thumbnailLink: driveRes.thumbnailLink || '',
            parentFolderId: parentFolderId || '',
            parentFolderName: parentFolderName || '',
            clientId: clientId || '',
            clientName: resolvedClientName,
            serviceOrderId: serviceOrderId || '',
            serviceOrderCode: resolvedSOCode,
            category: category || 'general',
            width: resolvedW ? Number(resolvedW) : undefined,
            height: resolvedH ? Number(resolvedH) : undefined,
            durationMillis: resolvedDur ? Number(resolvedDur) : undefined,
            createdBy: req.auth.user.name,
        });
        (0, notificationService_1.notifyEvent)({
            tenantId,
            module: 'drive',
            type: 'info',
            title: 'Nuevo archivo en Drive',
            message: `Se subió el archivo "${created.name}"`,
            entityId: created.id,
            link: '/?module=drive',
            actorUserId: req.auth.user.id,
            actorUserName: req.auth.user.name,
        }).catch(() => { });
        res.status(201).json({ file: created });
    }
    catch (err) {
        const isQuotaOrClient = err.message?.includes('cuota') ||
            err.message?.includes('quota') ||
            err.message?.includes('OAuth') ||
            err.message?.includes('permiso');
        res.status(isQuotaOrClient ? 403 : 500).json({ error: err.message });
    }
});
// =============================================================================
// 6. GESTIÓN DE CARPETAS Y BLUEPRINTS (CON SINCRONIZACIÓN BIDIRECCIONAL)
// =============================================================================
router.get('/folders', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const { clientId, serviceOrderId } = req.query;
        // 1. Asegurar credenciales activas del tenant
        await ensureDriveConfig(req);
        // 2. Sincronización inteligente no bloqueante: responde en <5ms desde BD local
        const forceSync = req.query.sync === 'true';
        if (forceSync) {
            await runSharedGoogleSync(tenantId, true);
        }
        else {
            runSharedGoogleSync(tenantId, false).catch(() => { });
        }
        const folders = await db_1.db.getDriveFolders(tenantId, { clientId, serviceOrderId });
        res.json({ folders });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
router.post('/folders', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.manage_folders'), async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const { name, parentFolderId, clientId, serviceOrderId, folderType, color } = req.body;
        if (!name || !name.trim()) {
            res.status(400).json({ error: 'El nombre de la carpeta es obligatorio.' });
            return;
        }
        await ensureDriveConfig(req);
        if (!googleDriveService_1.googleDriveService.isReady()) {
            res.status(503).json({ error: 'Google Drive no está configurado.' });
            return;
        }
        // Si ya existe la subcarpeta con el mismo nombre en ese padre, devolver la existente (ideal para Directory Drop recursivo)
        const existingFolders = await db_1.db.getDriveFolders(tenantId);
        const targetParent = parentFolderId || googleDriveService_1.googleDriveService.getRootFolderId() || '';
        const duplicateFolder = existingFolders.find((f) => f.name.toLowerCase() === name.trim().toLowerCase() &&
            (f.parentGoogleFolderId || '') === targetParent);
        if (duplicateFolder) {
            res.status(200).json({ folder: duplicateFolder });
            return;
        }
        const createdFolder = await googleDriveService_1.googleDriveService.createFolder(name.trim(), parentFolderId);
        if (color && googleDriveService_1.googleDriveService.isReady()) {
            try {
                await googleDriveService_1.googleDriveService.updateItemMetadata(createdFolder.id, { folderColorRgb: color });
            }
            catch { }
        }
        const saved = await db_1.db.createDriveFolder({
            tenantId,
            googleFolderId: createdFolder.id,
            name: createdFolder.name,
            parentGoogleFolderId: targetParent,
            clientId: clientId || '',
            serviceOrderId: serviceOrderId || '',
            folderType: folderType || 'custom',
            color: color || '',
            starred: false,
            webViewLink: createdFolder.webViewLink || '',
        });
        res.status(201).json({ folder: saved });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
router.patch('/folders/:id', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.manage_folders'), async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const id = req.params.id;
        const { name, color, starred, parentFolderId, clientId, serviceOrderId } = req.body;
        await ensureDriveConfig(req);
        const folder = await db_1.db.getDriveFolderById(id, tenantId);
        if (!folder) {
            res.status(404).json({ error: 'Carpeta no encontrada.' });
            return;
        }
        if (googleDriveService_1.googleDriveService.isReady() && folder.googleFolderId) {
            try {
                if (name !== undefined || color !== undefined || starred !== undefined) {
                    await googleDriveService_1.googleDriveService.updateItemMetadata(folder.googleFolderId, {
                        ...(name && name.trim() ? { name: name.trim() } : {}),
                        ...(color !== undefined && color ? { folderColorRgb: color } : {}),
                        ...(starred !== undefined ? { starred: Boolean(starred) } : {}),
                    });
                }
                if (parentFolderId && parentFolderId !== folder.parentGoogleFolderId) {
                    await googleDriveService_1.googleDriveService.moveFileOrFolder(folder.googleFolderId, parentFolderId, folder.parentGoogleFolderId);
                }
            }
            catch (gErr) {
                console.warn('[Drive Folder Patch] Aviso actualizando en Google Drive:', gErr.message);
            }
        }
        const updated = await db_1.db.updateDriveFolder(folder.id, tenantId, {
            ...(name && name.trim() ? { name: name.trim() } : {}),
            ...(color !== undefined ? { color } : {}),
            ...(starred !== undefined ? { starred: Boolean(starred) } : {}),
            ...(parentFolderId !== undefined ? { parentGoogleFolderId: parentFolderId } : {}),
            ...(clientId !== undefined ? { clientId } : {}),
            ...(serviceOrderId !== undefined ? { serviceOrderId } : {}),
        });
        res.json({ folder: updated });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// Crear estructura de carpetas predefinida (Blueprint) para un Cliente u Orden de Servicio
router.post('/blueprint/apply', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.manage_folders'), async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const { targetName, module, clientId, serviceOrderId, customSubfolders, blueprintId, } = req.body;
        if (!targetName || !targetName.trim()) {
            res.status(400).json({ error: 'El nombre de la carpeta principal es obligatorio.' });
            return;
        }
        if (!googleDriveService_1.googleDriveService.isReady()) {
            res.status(503).json({ error: 'Google Drive no está configurado.' });
            return;
        }
        let subfoldersToCreate = [];
        if (Array.isArray(customSubfolders) && customSubfolders.length > 0) {
            subfoldersToCreate = customSubfolders;
        }
        else {
            const blueprints = await db_1.db.getDriveFolderBlueprints(tenantId);
            let bp = blueprints.find((b) => b.id === blueprintId);
            if (!bp) {
                bp = blueprints.find((b) => b.module === module && b.isDefault) || blueprints[0];
            }
            if (bp && bp.structure) {
                subfoldersToCreate = bp.structure.map((item) => item.name);
            }
        }
        if (subfoldersToCreate.length === 0) {
            subfoldersToCreate = [
                '01_Brief_y_Referencias',
                '02_Editables_y_Recursos',
                '03_Entregables_Finales',
            ];
        }
        // 1. Crear jerarquía en Google Drive
        const result = await googleDriveService_1.googleDriveService.createBlueprintHierarchy(targetName.trim(), subfoldersToCreate, googleDriveService_1.googleDriveService.getRootFolderId());
        // 2. Registrar carpeta principal en BD
        const mainSaved = await db_1.db.createDriveFolder({
            tenantId,
            googleFolderId: result.mainFolder.id,
            name: result.mainFolder.name,
            parentGoogleFolderId: googleDriveService_1.googleDriveService.getRootFolderId() || '',
            clientId: clientId || '',
            serviceOrderId: serviceOrderId || '',
            folderType: module === 'clients' ? 'client_root' : 'os_root',
            webViewLink: result.mainFolder.webViewLink || '',
        });
        // 3. Registrar subcarpetas en BD
        const subSavedList = [];
        for (const sub of result.subfolders) {
            const subSaved = await db_1.db.createDriveFolder({
                tenantId,
                googleFolderId: sub.id,
                name: sub.name,
                parentGoogleFolderId: result.mainFolder.id,
                clientId: clientId || '',
                serviceOrderId: serviceOrderId || '',
                folderType: 'blueprint_subfolder',
                webViewLink: sub.webViewLink || '',
            });
            subSavedList.push(subSaved);
        }
        res.status(201).json({
            mainFolder: mainSaved,
            subfolders: subSavedList,
        });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// Listar plantillas de carpetas (Blueprints)
router.get('/blueprints', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const blueprints = await db_1.db.getDriveFolderBlueprints(tenantId);
        res.json({ blueprints });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
router.post('/blueprints', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.manage_folders'), async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const { name, description, module, structure, isDefault } = req.body;
        if (!name || !name.trim()) {
            res.status(400).json({ error: 'El nombre de la plantilla es obligatorio.' });
            return;
        }
        const created = await db_1.db.createDriveFolderBlueprint({
            tenantId,
            name: name.trim(),
            description: description || '',
            module: module || 'general',
            structure: structure || [],
            isDefault: Boolean(isDefault),
        });
        res.status(201).json({ blueprint: created });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
router.delete('/blueprints/:id', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.manage_folders'), async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const ok = await db_1.db.deleteDriveFolderBlueprint(req.params.id, tenantId);
        if (!ok) {
            res.status(404).json({ error: 'Plantilla no encontrada.' });
            return;
        }
        res.json({ success: true });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// =============================================================================
// 7. OPERACIONES DE ARCHIVOS: RENOMBRAR, ELIMINAR, ETC.
// =============================================================================
router.patch('/files/:id', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.upload'), async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const id = req.params.id;
        const { name, category, clientId, clientName, serviceOrderId, serviceOrderCode, starred, parentFolderId, parentFolderName, width, height, durationMillis, } = req.body;
        await ensureDriveConfig(req);
        const file = await db_1.db.getDriveFileById(id, tenantId);
        if (!file) {
            res.status(404).json({ error: 'Archivo no encontrado.' });
            return;
        }
        // Si cambió el nombre, renombrar en Google Drive
        if (name && name.trim() && name.trim() !== file.name && googleDriveService_1.googleDriveService.isReady()) {
            try {
                await googleDriveService_1.googleDriveService.renameFileOrFolder(file.googleFileId, name.trim());
            }
            catch (e) {
                console.warn('[Drive Rename] Error renombrando en Google:', e.message);
            }
        }
        // Si cambió starred
        if (starred !== undefined && googleDriveService_1.googleDriveService.isReady()) {
            try {
                await googleDriveService_1.googleDriveService.updateItemMetadata(file.googleFileId, { starred: Boolean(starred) });
            }
            catch (e) {
                console.warn('[Drive Star] Error destacando en Google:', e.message);
            }
        }
        // Si se movió a otra carpeta
        if (parentFolderId && parentFolderId !== file.parentFolderId && googleDriveService_1.googleDriveService.isReady()) {
            try {
                await googleDriveService_1.googleDriveService.moveFileOrFolder(file.googleFileId, parentFolderId, file.parentFolderId);
            }
            catch (e) {
                console.warn('[Drive Move] Error moviendo en Google:', e.message);
            }
        }
        const updated = await db_1.db.updateDriveFile(id, tenantId, {
            ...(name ? { name: name.trim() } : {}),
            ...(category ? { category } : {}),
            ...(clientId !== undefined ? { clientId, clientName } : {}),
            ...(serviceOrderId !== undefined ? { serviceOrderId, serviceOrderCode } : {}),
            ...(starred !== undefined ? { starred: Boolean(starred) } : {}),
            ...(parentFolderId ? { parentFolderId, parentFolderName: parentFolderName || file.parentFolderName } : {}),
            ...(width !== undefined ? { width: Number(width) } : {}),
            ...(height !== undefined ? { height: Number(height) } : {}),
            ...(durationMillis !== undefined ? { durationMillis: Number(durationMillis) } : {}),
        });
        res.json({ file: updated });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
router.delete('/files/:id', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.delete'), async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const id = req.params.id;
        await ensureDriveConfig(req);
        const file = await db_1.db.getDriveFileById(id, tenantId);
        if (!file) {
            res.status(404).json({ error: 'Archivo no encontrado.' });
            return;
        }
        // Eliminar de Google Drive
        if (googleDriveService_1.googleDriveService.isReady() && file.googleFileId) {
            try {
                await googleDriveService_1.googleDriveService.deleteFileOrFolder(file.googleFileId);
            }
            catch (e) {
                console.warn('[Drive Delete] No se pudo borrar en Google Drive:', e.message);
            }
        }
        await db_1.db.deleteDriveFile(id, tenantId);
        res.json({ success: true });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
router.delete('/folders/:id', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.manage_folders'), async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const id = req.params.id;
        await ensureDriveConfig(req);
        const folders = await db_1.db.getDriveFolders(tenantId);
        const folder = folders.find((f) => f.id === id || f.googleFolderId === id);
        const targetGoogleId = folder?.googleFolderId || id;
        // Borrar de Google Drive
        if (googleDriveService_1.googleDriveService.isReady()) {
            try {
                await googleDriveService_1.googleDriveService.deleteFileOrFolder(targetGoogleId);
            }
            catch (e) {
                console.warn('[Drive Folder Delete] Error borrando en Google:', e.message);
            }
        }
        await db_1.db.deleteDriveFolder(targetGoogleId, tenantId);
        if (folder && folder.id !== targetGoogleId) {
            await db_1.db.deleteDriveFolder(folder.id, tenantId);
        }
        res.json({ success: true });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// ACCIONES EN LOTE (BATCH): Mover, Eliminar, Destacar o Reasignar múltiples archivos/carpetas
router.post('/batch', auth_1.requireAuth, (0, auth_1.requirePermission)('drive.upload'), async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const { action, fileIds = [], folderIds = [], targetFolderId, targetFolderName, starred, clientId, clientName, serviceOrderId, serviceOrderCode, category } = req.body;
        await ensureDriveConfig(req);
        let processedCount = 0;
        if (action === 'move' && targetFolderId) {
            // Mover archivos
            for (const fId of fileIds) {
                const file = await db_1.db.getDriveFileById(fId, tenantId);
                if (file) {
                    if (googleDriveService_1.googleDriveService.isReady()) {
                        try {
                            await googleDriveService_1.googleDriveService.moveFileOrFolder(file.googleFileId, targetFolderId, file.parentFolderId);
                        }
                        catch (e) {
                            console.warn('[Batch Move File Error]:', e);
                        }
                    }
                    await db_1.db.updateDriveFile(file.id, tenantId, {
                        parentFolderId: targetFolderId,
                        parentFolderName: targetFolderName || '',
                    });
                    processedCount++;
                }
            }
            // Mover carpetas
            for (const fldId of folderIds) {
                const fld = await db_1.db.getDriveFolderById(fldId, tenantId);
                if (fld && fld.googleFolderId !== targetFolderId) {
                    if (googleDriveService_1.googleDriveService.isReady()) {
                        try {
                            await googleDriveService_1.googleDriveService.moveFileOrFolder(fld.googleFolderId, targetFolderId, fld.parentGoogleFolderId);
                        }
                        catch (e) {
                            console.warn('[Batch Move Folder Error]:', e);
                        }
                    }
                    await db_1.db.updateDriveFolder(fld.id, tenantId, { parentGoogleFolderId: targetFolderId });
                    processedCount++;
                }
            }
        }
        else if (action === 'delete') {
            for (const fId of fileIds) {
                const file = await db_1.db.getDriveFileById(fId, tenantId);
                if (file) {
                    if (googleDriveService_1.googleDriveService.isReady() && file.googleFileId) {
                        try {
                            await googleDriveService_1.googleDriveService.deleteFileOrFolder(file.googleFileId);
                        }
                        catch { }
                    }
                    await db_1.db.deleteDriveFile(file.id, tenantId);
                    processedCount++;
                }
            }
            for (const fldId of folderIds) {
                const fld = await db_1.db.getDriveFolderById(fldId, tenantId);
                const gId = fld?.googleFolderId || fldId;
                if (googleDriveService_1.googleDriveService.isReady()) {
                    try {
                        await googleDriveService_1.googleDriveService.deleteFileOrFolder(gId);
                    }
                    catch { }
                }
                await db_1.db.deleteDriveFolder(gId, tenantId);
                processedCount++;
            }
        }
        else if (action === 'star') {
            const isStarred = Boolean(starred);
            for (const fId of fileIds) {
                const file = await db_1.db.getDriveFileById(fId, tenantId);
                if (file) {
                    if (googleDriveService_1.googleDriveService.isReady()) {
                        try {
                            await googleDriveService_1.googleDriveService.updateItemMetadata(file.googleFileId, { starred: isStarred });
                        }
                        catch { }
                    }
                    await db_1.db.updateDriveFile(file.id, tenantId, { starred: isStarred });
                    processedCount++;
                }
            }
            for (const fldId of folderIds) {
                const fld = await db_1.db.getDriveFolderById(fldId, tenantId);
                if (fld) {
                    if (googleDriveService_1.googleDriveService.isReady()) {
                        try {
                            await googleDriveService_1.googleDriveService.updateItemMetadata(fld.googleFolderId, { starred: isStarred });
                        }
                        catch { }
                    }
                    await db_1.db.updateDriveFolder(fld.id, tenantId, { starred: isStarred });
                    processedCount++;
                }
            }
        }
        else if (action === 'assign') {
            for (const fId of fileIds) {
                const file = await db_1.db.getDriveFileById(fId, tenantId);
                if (file) {
                    await db_1.db.updateDriveFile(file.id, tenantId, {
                        ...(clientId !== undefined ? { clientId, clientName } : {}),
                        ...(serviceOrderId !== undefined ? { serviceOrderId, serviceOrderCode } : {}),
                        ...(category ? { category } : {}),
                    });
                    processedCount++;
                }
            }
        }
        res.json({ success: true, processedCount });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// Caché ligero en memoria para miniaturas públicas (evita llamadas repetidas a Drive)
const thumbnailCache = new Map();
const inFlightThumbnails = new Map();
const THUMB_CACHE_MAX = 250;
const THUMB_CACHE_TTL_MS = 30 * 60 * 1000; // 30 min
function getCachedThumb(key) {
    const entry = thumbnailCache.get(key);
    if (!entry)
        return null;
    if (Date.now() > entry.expiresAt) {
        thumbnailCache.delete(key);
        return null;
    }
    return entry;
}
function setCachedThumb(key, buffer, contentType) {
    if (thumbnailCache.size >= THUMB_CACHE_MAX) {
        const firstKey = thumbnailCache.keys().next().value;
        if (firstKey)
            thumbnailCache.delete(firstKey);
    }
    thumbnailCache.set(key, { buffer, contentType, expiresAt: Date.now() + THUMB_CACHE_TTL_MS });
}
// STREAMING MULTIMEDIA NATIVO (HTTP Range 206 optimizado para Video, Audio y PDF)
const VIDEO_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB por segmento inicial para arranque veloz
async function streamDriveFileResponse(req, res, file) {
    if (!googleDriveService_1.googleDriveService.isReady()) {
        res.status(503).json({ error: 'Google Drive no configurado.' });
        return;
    }
    let effectiveRange = req.headers.range;
    const isVideo = Boolean(file.mimeType && file.mimeType.startsWith('video/'));
    // Si es video y el navegador pide un rango abierto (ej. bytes=0-), limitar el segmento a 4MB
    // para obtener el primer frame casi al instante y evitar descargas masivas innecesarias.
    if (isVideo && effectiveRange && file.size && file.size > VIDEO_CHUNK_BYTES) {
        const openRangeMatch = effectiveRange.match(/^bytes=(\d+)-$/);
        if (openRangeMatch) {
            const start = parseInt(openRangeMatch[1], 10);
            if (!Number.isNaN(start) && start < file.size) {
                const end = Math.min(start + VIDEO_CHUNK_BYTES - 1, file.size - 1);
                effectiveRange = `bytes=${start}-${end}`;
            }
        }
    }
    const abortController = new AbortController();
    let clientClosed = false;
    const handleClose = () => {
        clientClosed = true;
        abortController.abort();
    };
    res.on('close', handleClose);
    let driveRes;
    try {
        driveRes = await googleDriveService_1.googleDriveService.streamFileMedia(file.googleFileId, effectiveRange, abortController.signal);
    }
    catch (err) {
        res.off('close', handleClose);
        if (clientClosed || err?.name === 'AbortError')
            return;
        throw err;
    }
    if (clientClosed) {
        try {
            await driveRes.body?.cancel();
        }
        catch { }
        return;
    }
    res.status(driveRes.status);
    driveRes.headers.forEach((value, key) => {
        const lower = key.toLowerCase();
        // Evitar re-enviar cabeceras de transporte conflictivas
        if (lower !== 'transfer-encoding' && lower !== 'connection') {
            res.setHeader(key, value);
        }
    });
    if (file.mimeType && !res.getHeader('content-type')) {
        res.setHeader('content-type', file.mimeType);
    }
    res.setHeader('accept-ranges', 'bytes');
    if (!res.getHeader('cache-control')) {
        res.setHeader('cache-control', 'public, max-age=86400');
    }
    if (!driveRes.body) {
        res.off('close', handleClose);
        res.end();
        return;
    }
    // Pipe WebStream -> Node response con backpressure y cancelación limpia al cerrar/hacer seek
    const reader = driveRes.body.getReader();
    try {
        while (!clientClosed && !res.writableEnded && !res.destroyed) {
            const { done, value } = await reader.read();
            if (done || clientClosed || res.writableEnded || res.destroyed)
                break;
            const canContinue = res.write(value);
            if (!canContinue) {
                await new Promise((resolve) => {
                    const onDrain = () => {
                        res.off('close', onDrain);
                        resolve();
                    };
                    res.once('drain', onDrain);
                    res.once('close', onDrain);
                });
            }
        }
        if (!clientClosed && !res.writableEnded && !res.destroyed) {
            res.end();
        }
    }
    catch (streamErr) {
        if (!clientClosed && streamErr?.name !== 'AbortError' && !res.destroyed) {
            res.destroy();
        }
    }
    finally {
        res.off('close', handleClose);
        try {
            await reader.cancel();
        }
        catch { }
    }
}
// METADATA ULTRA-RÁPIDA (<2ms desde DB local) para detectar tipo MIME, dimensiones y duración sin descargar el archivo
router.get('/meta/:id', async (req, res) => {
    try {
        const id = req.params.id;
        const file = await db_1.db.getDriveFileByIdAnyTenant(id);
        if (!file) {
            res.status(404).json({ error: 'Archivo no encontrado.' });
            return;
        }
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.json({
            id: file.id,
            name: file.name,
            mimeType: file.mimeType,
            size: file.size || 0,
            width: file.width || null,
            height: file.height || null,
            durationMillis: file.durationMillis || null,
            thumbnailUrl: `/api/drive/thumbnail/${encodeURIComponent(file.id)}?size=960`,
        });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// MINIATURA PÚBLICA EN ALTA RESOLUCIÓN (Para póster instantáneo de videos y tarjetas de grilla)
router.get('/thumbnail/:id', async (req, res) => {
    try {
        const id = req.params.id;
        const size = Math.min(1600, Math.max(200, Number(req.query.size) || 960));
        const cacheKey = `${id}:${size}`;
        const cached = getCachedThumb(cacheKey);
        if (cached) {
            res.setHeader('Content-Type', cached.contentType);
            res.setHeader('Cache-Control', 'public, max-age=86400');
            res.send(cached.buffer);
            return;
        }
        const file = await db_1.db.getDriveFileByIdAnyTenant(id);
        if (!file) {
            res.status(404).json({ error: 'Archivo no encontrado.' });
            return;
        }
        await ensureDriveConfigForTenant(file.tenantId);
        let pending = inFlightThumbnails.get(cacheKey);
        if (!pending) {
            pending = googleDriveService_1.googleDriveService
                .fetchHighResThumbnail(file.googleFileId, size, file.thumbnailLink)
                .finally(() => {
                inFlightThumbnails.delete(cacheKey);
            });
            inFlightThumbnails.set(cacheKey, pending);
        }
        const thumb = await pending;
        if (!thumb) {
            res.status(404).json({ error: 'Miniatura no disponible.' });
            return;
        }
        setCachedThumb(cacheKey, thumb.buffer, thumb.contentType);
        res.setHeader('Content-Type', thumb.contentType);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.send(thumb.buffer);
    }
    catch (err) {
        if (!res.headersSent) {
            res.status(500).json({ error: err.message });
        }
    }
});
router.get('/stream/:id', async (req, res) => {
    try {
        const id = req.params.id;
        const file = await db_1.db.getDriveFileByIdAnyTenant(id);
        if (!file) {
            res.status(404).json({ error: 'Archivo no encontrado.' });
            return;
        }
        await ensureDriveConfigForTenant(file.tenantId);
        await streamDriveFileResponse(req, res, file);
    }
    catch (err) {
        if (!res.headersSent) {
            res.status(500).json({ error: err.message });
        }
    }
});
router.get('/files/:id/stream', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const id = req.params.id;
        await ensureDriveConfig(req);
        const file = await db_1.db.getDriveFileById(id, tenantId);
        if (!file) {
            res.status(404).json({ error: 'Archivo no encontrado.' });
            return;
        }
        await streamDriveFileResponse(req, res, file);
    }
    catch (err) {
        if (!res.headersSent) {
            res.status(500).json({ error: err.message });
        }
    }
});
// PROXY DE MINIATURA EN ALTA RESOLUCIÓN (Para .psd, .ai, .indd, .pdf, imágenes)
router.get('/files/:id/thumbnail', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth.tenant.id;
        const id = req.params.id;
        const size = Number(req.query.size) || 1000;
        await ensureDriveConfig(req);
        const file = await db_1.db.getDriveFileById(id, tenantId);
        if (!file) {
            res.status(404).json({ error: 'Archivo no encontrado.' });
            return;
        }
        const thumb = await googleDriveService_1.googleDriveService.fetchHighResThumbnail(file.googleFileId, size);
        if (!thumb) {
            res.status(404).json({ error: 'Miniatura no disponible.' });
            return;
        }
        res.setHeader('Content-Type', thumb.contentType);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.send(thumb.buffer);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// Contenidos directos de una carpeta en Google Drive (para sincronización)
router.get('/google-contents', auth_1.requireAuth, async (req, res) => {
    try {
        if (!googleDriveService_1.googleDriveService.isReady()) {
            res.status(503).json({ error: 'Google Drive no está configurado.' });
            return;
        }
        const folderId = req.query.folderId;
        const items = await googleDriveService_1.googleDriveService.listGoogleDriveContents(folderId);
        res.json({ items });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
exports.default = router;
