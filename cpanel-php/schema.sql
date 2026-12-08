-- ─────────────────────────────────────────────────────────────────────────────
--  SCM PRO · Esquema MySQL / MariaDB para la administración de proyectos
-- ─────────────────────────────────────────────────────────────────────────────
--  Importar en cPanel → phpMyAdmin → (tu base de datos) → Importar.
--  Requiere MySQL 5.7+ o MariaDB 10.2+ (tipo JSON). Juego de caracteres utf8mb4.
--
--  projects        → proyectos del carrusel (imágenes y KPIs en JSON).
--  login_attempts  → registro de intentos fallidos (límite anti fuerza bruta).
-- ─────────────────────────────────────────────────────────────────────────────

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS projects (
  id           VARCHAR(40)      NOT NULL,               -- identificador (slug o aleatorio "p-…")
  title        VARCHAR(160)     NOT NULL,
  rubro        VARCHAR(32)      NOT NULL,               -- id de src/data/rubros.ts (electricidad, agua…)
  location     VARCHAR(120)     NOT NULL DEFAULT '',
  year         VARCHAR(9)       NOT NULL DEFAULT '',
  client       VARCHAR(120)     NOT NULL DEFAULT '',
  description  TEXT             NOT NULL,
  kpis         JSON             NOT NULL,               -- [{"value":"400 A","label":"Tablero general"}, …] (1 a 4)
  images       JSON             NOT NULL,               -- ["/uploads/projects/<32 hex>.webp", …] (0 a 5 URLs)
  published    TINYINT(1)       NOT NULL DEFAULT 1,     -- 0 = borrador (no se muestra en el sitio)
  sort_order   INT UNSIGNED     NOT NULL DEFAULT 0,     -- orden del carrusel (0 = primero)
  created_at   TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_public (published, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_attempts (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ip            VARCHAR(45)     NOT NULL,
  attempted_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ip_time (ip, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Proyectos iniciales (los mismos de src/data/projects.ts). Puedes editarlos o
-- borrarlos luego desde el panel. Sin fotos: la tarjeta usa la portada generada
-- hasta que subas imágenes.
INSERT IGNORE INTO projects (id, title, rubro, location, year, client, description, kpis, images, published, sort_order) VALUES
  ('cd-pudahuel', 'Normalización eléctrica de centro de distribución', 'electricidad', 'Pudahuel, RM', '2025', 'Operador logístico', 'Reemplazo del tablero general, nueva malla de tierra y canalización a la vista para 18.000 m² de bodega, ejecutado por etapas sin detener la operación nocturna.', '[{"value":"400 A","label":"Tablero general"},{"value":"1.200 m","label":"Canalización"},{"value":"TE1","label":"Declaración SEC"}]', '[]', 1, 0),
  ('vrf-las-condes', 'Climatización VRF para oficinas corporativas', 'climatizacion', 'Las Condes, RM', '2025', 'Edificio corporativo', 'Sistema VRF con recuperación de calor en cuatro pisos de oficinas: trazado de cobre, drenajes, control centralizado y puesta en marcha con balance por zona.', '[{"value":"48","label":"Unidades interiores"},{"value":"3","label":"Condensadoras VRF"},{"value":"2.400 m²","label":"Climatizados"}]', '[]', 1, 1),
  ('riego-colina', 'Red de riego tecnificado en PPR por termofusión', 'agua', 'Colina, RM', '2024', 'Parcela agrícola', 'Matrices y sub-matrices en PPR termofusionado, caseta de filtrado y sectorización automática con programador, entregado con prueba hidrostática certificada.', '[{"value":"3,5 ha","label":"Cobertura"},{"value":"Ø 63–110","label":"PPR (mm)"},{"value":"10 bar","label":"Prueba hidrostática"}]', '[]', 1, 2),
  ('cctv-chicureo', 'CCTV IP y control de acceso para condominio', 'seguridad', 'Chicureo, RM', '2024', 'Comunidad residencial', 'Cámaras IP con analítica de perímetro, enlaces inalámbricos entre portería y casetas, y control de acceso vehicular con lectura de tags para residentes.', '[{"value":"32","label":"Cámaras 4 MP"},{"value":"6","label":"Accesos controlados"},{"value":"30 días","label":"Grabación en NVR"}]', '[]', 1, 3),
  ('fibra-concepcion', 'Backbone de fibra óptica para campus educativo', 'infraestructura', 'Concepción, Biobío', '2024', 'Institución educacional', 'Troncal de fibra monomodo entre seis edificios, salas de comunicaciones ordenadas y cableado horizontal Cat6A certificado punto a punto.', '[{"value":"1,8 km","label":"Fibra monomodo"},{"value":"14","label":"Racks"},{"value":"420","label":"Puntos Cat6A"}]', '[]', 1, 4),
  ('frio-rancagua', 'Cámara de frío para planta de alimentos', 'refrigeracion', 'Rancagua, O''Higgins', '2023', 'Industria alimentaria', 'Cámara de congelados en panel aislado con equipos de respaldo, cortina de aire en el acceso y monitoreo remoto de temperatura con alertas.', '[{"value":"−18 °C","label":"Régimen"},{"value":"220 m³","label":"Volumen"},{"value":"24/7","label":"Monitoreo remoto"}]', '[]', 1, 5)
;
