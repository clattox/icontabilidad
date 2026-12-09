# Documentos legales en borrador

Esta rama (`privacidad-borrador`) guarda, sin publicar, los borradores pendientes de revisión de un abogado:

- Política de privacidad: ya implementada como página en `src/app/privacidad/page.tsx`, con enlaces desde la landing (`Landing.tsx`) y desde el registro (`auth/register/page.tsx`).
- Términos y condiciones: texto en `docs/legal/terminos-y-condiciones-borrador.md`. Falta convertirlos en página (`/terminos`) y agregar la casilla de aceptación al registro, con migración SQL para guardar fecha y versión aceptada.

Pendiente antes de publicar: revisión legal, decisiones marcadas con **[DECISIÓN]** y **[ABOGADO]**, y confirmar los datos de contacto y de identificación del titular. Para publicar: fusionar esta rama en `main`.
