# Guía de mantenimiento — sitio SCM PRO

Guía breve para actualizar el sitio sin enredos. No necesitas saber programar
para cambiar textos, números o colores: solo editar el archivo indicado,
guardar y revisar.

---

## 1. Poner el sitio en marcha

```bash
npm install        # solo la primera vez
npm run dev        # abre http://127.0.0.1:3005 (se recarga solo al guardar)
npm run build      # antes de publicar: confirma que todo compila
```

El puerto es fijo (3005). Si está ocupado, el comando falla en vez de usar otro.

---

## 2. ¿Dónde cambio cada cosa?

| Quiero cambiar…                                   | Archivo                                    |
|---------------------------------------------------|--------------------------------------------|
| Teléfonos, correo, dirección, logos               | `src/data/site.ts`                         |
| Titular, botones, menús, textos del formulario    | `src/data/content.ts`                      |
| Servicios (título, descripción, ícono, orden)     | `src/data/services.ts`                     |
| Proyectos de la galería (y sus 3 métricas)        | `src/data/projects.ts`                     |
| SEO: título, descripción, palabras clave, dominio  | `src/data/content.ts` → `seo`              |
| Dirección estructurada y zona de atención (Google) | `src/data/site.ts` → `postalAddress`, `areaServed` |
| Datos estructurados JSON-LD (schema.org)          | `src/components/seo/JsonLd.tsx`            |
| Imagen al compartir el enlace (1200×630)          | `src/app/og-card.tsx`                      |
| Colores (tema claro y oscuro)                     | `src/app/globals.css` (bloque comentado)   |
| Fuentes tipográficas                              | `src/config/fonts.ts`                      |
| Estela del cursor (colores, opacidad) y desenfoque al hacer scroll | `src/config/effects.ts`   |
| Pie desplegable ("Ver / Ocultar") y cotizador web de Dagn Group SpA | `src/data/credits.ts`                      |
| Destino del cotizador (WhatsApp / correo de Dagn) | `src/data/credits.ts` → `dagnContact`      |
| Dominios externos permitidos en enlaces           | `src/lib/security.ts` → `ALLOWED_EXTERNAL_HOSTS` |
| Cabeceras de seguridad del servidor               | `next.config.ts`                           |
| Atajo secreto, API de cPanel, límites de fotos    | `src/config/admin.ts`                      |
| Rubros y sus KPIs por defecto                     | `src/data/rubros.ts`                       |
| Textos del login y del panel de administración    | `src/data/admin.ts`                        |
| Credenciales y rutas en el servidor (cPanel)      | `cpanel-php/INSTRUCTIVO_CPANEL.md`         |

### Ejemplos rápidos

- **Cambiar un número de WhatsApp:** en `src/data/site.ts`, edita `display`
  (`"+56 9 1234 5678"`). El dock, el botón 24/7 y el formulario se actualizan solos.
- **Agregar un proyecto:** en `src/data/projects.ts`, copia un bloque `{ … }`
  completo, cambia sus textos y usa un `id` nuevo (sin espacios). `serviceId`
  debe ser uno de los `id` de `src/data/services.ts`.
- **Usar una foto real en un proyecto:** guarda la imagen en
  `public/images/projects/` y agrega `cover: "/images/projects/mi-foto.jpg"`.
- **Cambiar el rojo de marca:** en `src/app/globals.css`, variable `--accent`
  (una vez en el bloque claro y otra en el oscuro).

Después de cualquier cambio: `npm run build`. Si algo quedó mal escrito
(una coma o comilla de más), el comando lo indica con archivo y línea.

---

## 3. Cómo está organizado el código

```
src/
├─ app/            Estructura de la página (layout, page) y estilos globales
├─ data/           CONTENIDO: textos, empresa, servicios, proyectos  ← lo más editado
├─ config/         AJUSTES: tema, fuentes, efectos visuales
├─ lib/            Utilidades: seguridad de enlaces, constructores de enlaces,
│                  bucles de animación compartidos, tema
└─ components/
   ├─ layout/      Navbar, dock de contacto, pie, selector de tema
   ├─ hero/        Portada: titular, contacto, servicios, escenario del isotipo
   ├─ projects/    Galería de proyectos (carrusel + tarjetas)
   ├─ visit/       Formulario de visita técnica y su estado
   ├─ credits/     Botón "Ver / Ocultar", pie moderno y cotizador web (Dagn Group)
   ├─ seo/         Datos estructurados JSON-LD para Google
   ├─ admin/       Acceso oculto (atajo), login y panel de proyectos
   ├─ effects/     Efectos visuales: estela del cursor, partículas, isotipo
   │               WebGL (liquid/), desenfoque de scroll
   └─ ui/          Piezas reutilizables: botones, enlace seguro, logos…
```

Regla práctica: **los componentes no llevan textos ni datos escritos a mano**;
los leen de `src/data/`. Así un cambio de contenido nunca obliga a tocar código.

---

## 4. Seguridad (qué está protegido y cómo mantenerlo)

- **Enlaces:** todo `href` pasa por `src/lib/security.ts`. Se bloquean
  `javascript:`, `data:`, `http:` y cualquier dominio externo que no esté en
  `ALLOWED_EXTERNAL_HOSTS` (hoy solo `wa.me`). Los `mailto:` solo pueden ir al
  correo oficial. Para un enlace nuevo usa el componente `SafeLink`
  (`src/components/ui/SafeLink.tsx`) o `PillButton` con `href`: ambos validan y
  agregan `rel="noopener noreferrer"` a los enlaces externos.
- **WhatsApp / correo:** se arman en `src/lib/links.ts` con los números y el
  correo de `src/data/site.ts`. El visitante solo escribe el mensaje; el
  destino no se puede alterar desde el formulario.
- **Cotizador de Dagn Group** (pie que abre el botón "Ver"): el mensaje, teléfono y correo
  se validan y sanean; el rubro solo puede ser una opción de la lista. El envío
  va siempre a `dagnContact` (WhatsApp o correo); el visitante no puede cambiar
  el destino. Los `mailto:` solo se permiten hacia los correos de
  `ALLOWED_MAILTO_RECIPIENTS` (SCM PRO y Dagn Group).
- **Formulario:** cada campo tiene largo máximo, se limpian caracteres de
  control y el servicio debe existir en la lista. React escapa todo el texto al
  mostrarlo. **Nunca uses `dangerouslySetInnerHTML` con datos del usuario.**
- **Cabeceras HTTP** (`next.config.ts`): Content-Security-Policy, `nosniff`,
  `Referrer-Policy`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy`,
  `Cross-Origin-Opener-Policy`. Al publicar con HTTPS, agrega
  `upgrade-insecure-requests` a la CSP (ver comentario en el archivo).
- **¿Agregar un enlace a otro dominio (p. ej. Instagram)?** Suma su dominio
  exacto (`"www.instagram.com"`) a `ALLOWED_EXTERNAL_HOSTS`. Sin comodines.

---

## 5. Efectos visuales y rendimiento

- **Estela del cursor** (`effects/LiquidGlassCursor.tsx`): capa WebGL fija en
  z 25, sin clics (`pointer-events: none`). Solo dibuja la estela, nunca copia
  el contenido de la página: por eso no deja "fantasmas" sobre textos o
  tarjetas. Se duerme sola cuando el cursor está quieto.
  En Modo Claro usa solo el tono rojo/magenta (sin componente oscuro) y una
  opacidad menor, para no dejar sombra gris: ajustable en
  `src/config/effects.ts` → `trail.lightOpacity`.
- **Desenfoque al hacer scroll** (`effects/ScrollMotionBlur.tsx`): solo afecta
  a `<main>` y al pie (marcados con `data-motion-blur`). El navbar, el dock y el
  formulario quedan siempre nítidos. En reposo no queda ningún filtro aplicado.
- **Partículas e isotipo** (`effects/RedParticleField.tsx`, `effects/liquid/`):
  se pausan fuera de pantalla y con la pestaña oculta.
- **Accesibilidad:** con `prefers-reduced-motion: reduce` (opción del sistema
  "reducir movimiento") se desactivan la estela, el desenfoque y las
  animaciones continuas. En pantallas táctiles no se monta la estela.
- `effects/LiquidGlassSurface.tsx` (refracción del contenido) **no** se usa en
  la página: captura el contenido como imagen y, si ese contenido cambia
  (acordeones, tarjetas), produce un efecto fantasma. Solo sirve para bloques
  estáticos.

---

### Pie de página y cotizador

- **Botón "Ver / Ocultar"** (abajo a la derecha): es el único interruptor del
  pie. "Ver" lo despliega y baja el scroll hasta mostrarlo; "Ocultar" sube lo
  justo y lo retira. Textos: `src/data/credits.ts` → `toggle`.
- **Cotizador plegado:** solo campo de texto + botón de datos (≡) + enviar (↑).
- **Cotizador desplegado** (al tocar el campo o el botón ≡): arriba aparecen
  teléfono, correo y rubro en 3 columnas iguales; abajo sigue el campo de texto
  con el botón de enviar a la derecha. Si al enviar falta un dato de contacto,
  se despliega sola y muestra el aviso.
- **Botón de envío:** círculo con ↑ que se despliega en píldora "Enviar" al
  pasar el cursor, al enfocarlo o cuando el mensaje ya está listo.
- **Destino:** hoy las solicitudes se envían por correo a
  `devops.terrible@gmail.com` (`dagnContact.email`). Tras enviar, la
  confirmación ofrece "Abrir correo de nuevo", "Copiar correo" y "Copiar
  mensaje" por si el navegador no abre el cliente de correo.
- **Botón "Ver / Ocultar":** su borde derecho se alinea con el borde derecho
  del contenido (lamas y flechas del carrusel). Luz interna y destello del
  borde: clases `.credits-glow` y `.credits-spark` en `src/app/globals.css`.

## 6. SEO e indexación en Google

| Qué                         | Dónde                                         | Resultado                    |
|-----------------------------|-----------------------------------------------|------------------------------|
| Título / descripción / palabras clave / dominio | `src/data/content.ts` → `seo` | `<title>`, `<meta>`, Open Graph, Twitter |
| URL canónica                | `seo.url` (se arma en `src/app/layout.tsx`)   | `<link rel="canonical">`     |
| Indexación y vistas previas | `src/app/layout.tsx` → `robots`               | `index, follow`, imagen grande |
| Reglas de rastreo           | `src/app/robots.ts`                           | `/robots.txt`                |
| Mapa del sitio              | `src/app/sitemap.ts` (agrega páginas nuevas en `routes`) | `/sitemap.xml`    |
| Imagen al compartir         | `src/app/og-card.tsx`                         | `/opengraph-image`, `/twitter-image` |
| Datos de empresa para Google| `src/components/seo/JsonLd.tsx` (lee `site.ts`, `services.ts`, `projects.ts`) | JSON-LD `LocalBusiness` + catálogo de servicios |

- **Si cambia el dominio:** edita solo `seo.url`. Canonical, sitemap, robots,
  Open Graph y JSON-LD se actualizan solos.
- **Contenido visible para Google:** los 6 servicios (incluidos los paneles
  cerrados del acordeón), los 6 proyectos y el pie están siempre en el HTML
  inicial; lo oculto usa alto 0 + `inert`, nunca `display: none` ni se
  desmonta. Hay un solo `<h1>` (titular del Hero), más `<header>`, `<nav>`,
  `<main>` y `<footer>`.
- **Efectos visuales** (estela, partículas, desenfoque): capas con
  `pointer-events: none` que se montan en el navegador; no tapan ni retrasan
  el HTML que lee Google.
- **Al publicar:** en Google Search Console, verifica el dominio y envía
  `https://scm-pro.cl/sitemap.xml`. Valida el JSON-LD en
  https://search.google.com/test/rich-results.
- En `npm run dev` la imagen OG apunta a `localhost` (Next lo hace a
  propósito); en producción usa `https://scm-pro.cl`.

## 7. Administración de proyectos (panel oculto)

- **Abrir:** en el sitio, **Ctrl + L** con el foco fuera de un campo de texto
  (configurable en `src/config/admin.ts` → `shortcut`; alternativa
  Ctrl + Alt + L). No hay botones visibles de "Admin".
- **Qué permite:** crear, editar, ordenar (↑ ↓) y eliminar proyectos; rubro con
  KPIs precargados y editables (1 a 4); de 1 a 5 fotos (JPG/PNG/WebP, se
  reducen a 1920 px y se recodifican antes de subir); publicado / borrador.
  El carrusel se actualiza al instante.
- **Fotos en la tarjeta:** con 2 o más fotos aparece un carrusel interno con
  flechas y puntos sobre la imagen; avanza solo cada 4,5 s y se pausa con el
  cursor encima y 10 s después de usar flechas o puntos (`adminConfig.gallery`).
- **Datos:** `src/lib/projectsRepository.ts` habla con la API PHP
  (`cpanel-php/`). En producción sin API se muestran los proyectos de
  `src/data/projects.ts` y el panel no guarda.
- **Probar en local** (`npm run dev`, sin PHP): usuario `admin`, contraseña
  `scm-local` (cámbialas con `NEXT_PUBLIC_DEV_ADMIN_USER` /
  `NEXT_PUBLIC_DEV_ADMIN_PASSWORD` en `.env.local`). Los cambios quedan solo en
  ese navegador. Estas credenciales no existen en el build de producción.
- **Servidor:** instalación paso a paso en `cpanel-php/INSTRUCTIVO_CPANEL.md`.
- **SEO:** el HTML inicial y el JSON-LD usan `src/data/projects.ts`; los
  proyectos de la API se cargan en el navegador (Google también los ve al
  renderizar, pero conviene mantener ese archivo con proyectos reales).

## 8. Antes de publicar

1. `npm run build` sin errores.
2. Revisar en Claro, Oscuro y Sistema (selector en el navbar).
3. Probar en el móvil: dock de WhatsApp, formulario y galería.
4. Reemplazar los proyectos de ejemplo por obras reales.
