/**
 * Datos estructurados JSON-LD (schema.org) para Google Search.
 *
 * Describe a SCM PRO como negocio local de servicios técnicos
 * (`LocalBusiness` + `ProfessionalService`) con su dirección, teléfonos, correo,
 * zona de atención y el catálogo de los 6 servicios. Componente de servidor:
 * el <script> llega en el HTML inicial, sin JavaScript del navegador.
 *
 * ¿Dónde se edita cada dato?
 *   - Nombre, URL, descripción:      src/data/content.ts → `seo`
 *   - Correo, teléfonos, dirección,
 *     zona de atención, logos:       src/data/site.ts
 *   - Servicios del catálogo:        src/data/services.ts
 *   - Proyectos realizados:          src/data/projects.ts
 *
 * Validar: https://search.google.com/test/rich-results (pegar la URL publicada).
 */
import { seo } from "@/data/content";
import { site } from "@/data/site";
import { services } from "@/data/services";
import { projects } from "@/data/projects";

/** Teléfono en formato internacional E.164 (+56942176460). */
const e164 = (display: string) => `+${display.replace(/\D/g, "")}`;

export function JsonLd() {
  const id = `${seo.url}/#organizacion`;
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["LocalBusiness", "ProfessionalService"],
        "@id": id,
        name: site.brand,
        alternateName: "SCM PRO — Servicio, Construcción y Mantenimiento",
        url: seo.url,
        description: seo.description,
        email: site.email,
        telephone: e164(site.phones[0].display),
        logo: `${seo.url}${site.logo.light}`,
        image: `${seo.url}/opengraph-image`,
        address: { "@type": "PostalAddress", ...site.postalAddress },
        areaServed: site.areaServed.map((name) => ({ "@type": "AdministrativeArea", name })),
        knowsLanguage: "es-CL",
        contactPoint: site.phones.map((p) => ({
          "@type": "ContactPoint",
          telephone: e164(p.display),
          contactType: p.role,
          email: site.email,
          areaServed: "CL",
          availableLanguage: "es",
        })),
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: "Servicios de SCM PRO",
          itemListElement: services.map((s) => ({
            "@type": "Offer",
            itemOffered: {
              "@type": "Service",
              name: s.title,
              description: s.description,
              provider: { "@id": id },
              areaServed: "CL",
            },
          })),
        },
      },
      {
        "@type": "WebSite",
        "@id": `${seo.url}/#sitio`,
        url: seo.url,
        name: seo.siteName,
        inLanguage: "es-CL",
        publisher: { "@id": id },
      },
      {
        "@type": "ItemList",
        "@id": `${seo.url}/#proyectos`,
        name: "Proyectos realizados",
        itemListElement: projects.map((p, i) => ({
          "@type": "ListItem",
          position: i + 1,
          item: { "@type": "CreativeWork", name: p.title, description: p.description, creator: { "@id": id } },
        })),
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      // Datos propios (src/data), no del visitante. Igual se escapa "<" para que
      // ningún texto pueda cerrar la etiqueta <script> (recomendación de Next.js).
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
