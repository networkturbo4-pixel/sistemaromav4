---
name: roma-saas-design-system
version: 4.1.0
inspiration:
  - "https://github.com/voltagent/awesome-design-md (Linear / Stripe / Vercel SaaS clarity)"
tokens:
  colors:
    light:
      background: "#f8fafc"
      surface: "#ffffff"
      surface_elevated: "#ffffff"
      surface_subtle: "#f1f5f9"
      text_primary: "#0f172a"
      text_secondary: "#475569"
      text_muted: "#64748b"
      border_subtle: "rgba(15, 23, 42, 0.08)"
      border_strong: "rgba(15, 23, 42, 0.14)"
    dark:
      background: "#0b0d12"
      surface: "#12151e"
      surface_elevated: "#171b26"
      surface_subtle: "#1c2130"
      text_primary: "#f4f5f7"
      text_secondary: "#cbd5e1"
      text_muted: "#8a94a6"
      border_subtle: "rgba(255, 255, 255, 0.08)"
      border_strong: "rgba(255, 255, 255, 0.14)"
    semantic:
      accent: "var(--app-primary)"
      success: "#10b981"
      warning: "#f59e0b"
      danger: "#ef4444"
      info: "#3b82f6"
  typography:
    font_sans: "var(--app-font-family, 'Inter', system-ui, -apple-system, sans-serif)"
    font_mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace"
    scale:
      page_title: { size: "22px", weight: 700, lineHeight: 1.25, letterSpacing: "-0.025em" }
      section_title: { size: "15px", weight: 600, lineHeight: 1.35, letterSpacing: "-0.015em" }
      body: { size: "14px", weight: 400, lineHeight: 1.55, letterSpacing: "-0.005em" }
      caption: { size: "12px", weight: 500, lineHeight: 1.4, letterSpacing: "0" }
      overline: { size: "11px", weight: 600, lineHeight: 1.2, letterSpacing: "0.06em" }
  spacing:
    base: "4px"
    card_padding: "20px"
    modal_padding: "24px"
    section_gap: "20px"
  radius:
    sm: "8px"
    md: "12px"
    lg: "16px"
    xl: "20px"
    pill: "9999px"
  shadows:
    surface_light: "0 1px 2px rgba(15, 23, 42, 0.04), 0 0 0 1px rgba(15, 23, 42, 0.06)"
    surface_dark: "0 1px 2px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.04)"
    modal_light: "0 24px 48px -12px rgba(15, 23, 42, 0.18), 0 0 0 1px rgba(15, 23, 42, 0.08)"
    modal_dark: "0 28px 60px -12px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.06)"
    toast_light: "0 12px 32px -8px rgba(15, 23, 42, 0.16), 0 0 0 1px rgba(15, 23, 42, 0.07)"
    toast_dark: "0 18px 40px -10px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.10)"
---

# ROMA SaaS — Design System Specification (`DESIGN.md`)

> Basado en la estructura estándar de [VoltAgent/awesome-design-md](https://github.com/voltagent/awesome-design-md), combinando la precisión tipográfica de **Stripe**, la densidad limpia y bordes hairline de **Linear**, y la claridad neutral de **Vercel**, preservando la personalización dinámica multitenant (`--app-primary`, `--app-bg`, `--app-surface`).

---

## 1. Overview & Visual Atmosphere
- **Filosofía:** Precisión editorial SaaS. Interfaz sobria, rápida y silenciosa donde los datos, acciones y estados destacan por contraste real, jerarquía tipográfica y separación estructural con bordes hairline de `1px` — nunca por exceso de gradientes, brillos artificiales o sombras pesadas.
- **Multitenant-first:** Todos los acentos respetan `--app-primary` y `--app-secondary` del tenant activo, manteniendo superficies neutras de alto contraste en modo claro y oscuro.

## 2. Color Palette & Semantic Roles
- **Canvas (`--app-bg`):** Fondo raíz del workspace (`#f8fafc` en claro / `#0b0d12` en oscuro).
- **Surface (`--app-surface`):** Tarjetas, barras laterales, encabezados y modales (`#ffffff` en claro / `#12151e` en oscuro), siempre delimitados por `1px solid var(--app-border)`.
- **Border Hairline (`--app-border`):** Separación sutil de `1px` (`rgba(15, 23, 42, 0.08)` claro / `rgba(255, 255, 255, 0.08)` oscuro).
- **Estados semánticos:**
  - `success` (`#10b981`), `warning` (`#f59e0b`), `danger` (`#ef4444`), `info` (`#3b82f6`).
  - Usar fondos tintados sutiles (`10%–14%` opacidad) con texto de alto contraste y borde hairline al `20%`.

## 3. Typography Rules & Scale
- **Familia principal:** `Inter` (o la seleccionada por el tenant) con `font-feature-settings: "cv02", "cv03", "cv04", "cv11"` y `tabular-nums` en KPIs, montos, códigos y tablas.
- **Titulares:** Tracking ajustado (`-0.02em` a `-0.025em`), peso `600–700`, evitando `font-black` o mayúsculas excesivas en títulos largos.
- **Etiquetas de sección (Overlines):** `11px`, peso `600`, `letter-spacing: 0.06em`, color `--app-muted`.

## 4. Spacing & Layout Rhythm
- **Grilla base de 4px.**
- **Regla Global de Tarjetas (`.roma-grid-cards` sobre `@container roma-main`):**
  - **Laptop / Desktop (`>= 980px` de área útil, ej. laptop `1366px+` con sidebar):** exactamente **4 columnas** en todos los módulos de tarjetas (`Clientes`, `Servicios`, `Notas de Pago`, `Workspace`, `Campañas`, `Proyectos`).
  - **Ancho medio / DevTools abierto (`780px – 979px`):** **3 columnas** (evita aplastar montos, badges y textos).
  - **Tablet (`540px – 779px`):** **2 columnas**.
  - **Móvil (`< 540px`):** **1 columna**.
- **AppShell:** Sidebar estructurado (`268px`) con separación hairline, contenedor principal `.roma-main-canvas` (`container-type: inline-size`), y topbar translúcido (`backdrop-filter: blur(16px)`).
- **Contenedores y tarjetas:** Padding consistente (`16px–20px`), radios `12px–16px`, y transiciones de hover sutiles (`150ms cubic-bezier(0.16, 1, 0.3, 1)`).

## 5. Elevation, Depth & Overlays
- **Tarjetas:** Sin sombras difusas pesadas; usar `1px` hairline border + sombra de contacto mínima (`0 1px 2px`).
- **Modales (`<dialog>` y paneles):**
  - Backdrop translúcido con `blur(10px)` y oscurecimiento equilibrado (`rgba(9, 13, 22, 0.56)`).
  - Contenedor con doble filo (borde hairline exterior + `inset 0 1px 0 rgba(255,255,255,0.06)` en modo oscuro) y animación suave de entrada/salida con `@starting-style`, `transition-behavior: allow-discrete` y `overlay`.
  - Scroll contenido estrictamente dentro del modal (`overscroll-behavior: contain` en `dialog:modal` y `dialog::backdrop`).
- **Offcanvas / Drawers:** Panel lateral derecho de borde nítido con sombra direccional suave y animación fluida `translateX`.

## 6. Component Stylings

### 6.1 Apartados y Tarjetas (Sections & Cards)
- Encabezados de módulo con jerarquía clara: título principal `tracking-tight`, subtítulo en `--app-muted` y barra de acciones alineada a la derecha.
- Controles interactivos (botones, inputs, selects) con foco visible accesible (`outline: 2px solid var(--app-primary); outline-offset: 2px`), altura táctil consistente (`36px–40px`) y micro-feedback `active:scale-[0.98]`.

### 6.2 Modales (Dialogs, Command Palette, Notification Center, Profile)
- Estructura en 3 zonas limpias:
  1. **Header:** Icono en badge hairline (`36px–40px`), título `h1`/`h2`, subtítulo opcional y botón cerrar `<button>` con tamaño mínimo `32x32px`.
  2. **Body:** Espaciado generoso, scroll independiente con scrollbar discreto.
  3. **Footer:** Fondo sutilmente diferenciado con borde superior hairline; acción secundaria a la izquierda y acción primaria a la derecha.

### 6.3 Toasts (Notificaciones efímeras)
- Todas las variantes configurables (`minimal`, `glass`, `solid`, `dynamic-island`, `pill`) refinadas con:
  - Tipografía legible, espaciado equilibrado, borde hairline y barra de progreso sutil cuando tienen duración finita.
  - Respeto estricto de `prefers-reduced-motion`.
  - Accesibilidad: región `role="region" aria-label="Notificaciones"`, anuncio no intrusivo (`aria-live="polite"` / `ariaNotify` cuando está disponible), pausa de cierre automático al interactuar/enfocar (`onMouseEnter`/`onFocus`), y botón de cierre siempre enfocable por teclado.

### 6.4 Modal de Confirmación (`<dialog closedby="any">`)
- Usa `<dialog>` nativo con `showModal()`, `closedby="any"` y fallback `pointerdown`/`pointerup` fuera del bounding box.
- Las 4 variantes (`modern-center`, `glass-blur`, `split-banner`, `compact-sheet`) pulidas con estética Linear/Stripe:
  - Icono semántico en contenedor hairline con anillo sutil.
  - En acciones destructivas (`danger: true`), el botón seguro (**Cancelar**) recibe `autofocus` para evitar eliminaciones accidentales con `Enter`.
  - Botones con jerarquía clara, altura uniforme y estados hover/active precisos.

## 7. Do's & Don'ts
- **DO:** Usar bordes hairline (`1px`), `tabular-nums` en cifras, `prefers-reduced-motion`, y `overscroll-behavior: contain` en modales.
- **DON'T:** No usar sombras gigantes borrosas en tarjetas estáticas, no bloquear el render inicial con scripts síncronos en `<head>`, no usar `overflow: hidden` en `body` para bloquear scroll de modales.
