/**
 * Correo del superusuario (Claudio/ClauNet). Ver migración
 * 20261209_superusuario.sql y src/lib/admin-auth.ts.
 *
 * Vive en su propio archivo, sin ninguna dependencia de servidor, porque
 * también se usa desde componentes 'use client' (como el Navbar) solo para
 * decidir si se muestra el enlace al panel — la verificación real de
 * acceso siempre ocurre en el servidor, en admin-auth.ts.
 */
export const ADMIN_EMAIL = 'clattox@gmail.com'
