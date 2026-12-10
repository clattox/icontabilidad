import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Política de privacidad — iContabilidad',
  description: 'Cómo iContabilidad trata los datos personales de contadores, empresas y trabajadores.',
}

const FOCO =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]'
const ENLACE = `font-medium text-brand underline underline-offset-4 hover:text-brand-hover ${FOCO}`
const CORREO = 'claudio@claunet.cl'
const ACTUALIZADA = '9 de diciembre de 2026'

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold text-ink mb-3">{titulo}</h2>
      <div className="space-y-3 text-ink leading-relaxed">{children}</div>
    </section>
  )
}

function Lista({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-6">
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ul>
  )
}

export default function PrivacidadPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between px-6 py-4">
          <Link href="/" className={`flex items-center gap-3 ${FOCO}`}>
            <Image src="/icons/icon-192x192.png" alt="" width={28} height={28} className="rounded-control" />
            <span className="font-semibold text-ink">iContabilidad</span>
          </Link>
          <Link href="/auth/login" className={ENLACE}>
            Iniciar sesión
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-6 py-12">
        <h1 className="text-display font-semibold text-ink">Política de privacidad</h1>
        <p className="mt-2 text-sm text-muted">Última actualización: {ACTUALIZADA}</p>

        <p className="mt-6 text-ink leading-relaxed">
          Esta política explica qué datos personales trata iContabilidad, para qué los usa, con quién los comparte y
          qué derechos tienes. Está escrita para contadores y microempresarios, sin tecnicismos innecesarios.
        </p>

        <Seccion titulo="1. Quiénes somos">
          <p>
            iContabilidad es un producto de ClauNet (Claudio Torres), con sede en Cañete, Chile. Para consultas sobre
            privacidad o para ejercer tus derechos, escríbenos a{' '}
            <a href={`mailto:${CORREO}`} className={ENLACE}>
              {CORREO}
            </a>
            .
          </p>
        </Seccion>

        <Seccion titulo="2. Dos tipos de datos, dos roles">
          <p>Distinguimos entre:</p>
          <Lista
            items={[
              <>
                <strong>Datos de tu cuenta</strong> (tu nombre, correo y plan): nosotros decidimos para qué se usan, así
                que somos responsables de su tratamiento.
              </>,
              <>
                <strong>Datos de tus clientes</strong> que cargas en la plataforma (empresas, documentos tributarios,
                trabajadores y sus remuneraciones): tú decides qué cargar y para qué, así que tú eres el responsable.
                Nosotros los tratamos por tu cuenta, solo para prestarte el servicio, y no los usamos para otros fines.
              </>,
            ]}
          />
          <p>
            Como contador o empresario, debes contar con la autorización o el fundamento legal necesarios para cargar los
            datos de tus clientes y de sus trabajadores. Si un trabajador o cliente tuyo quiere ejercer sus derechos
            sobre esos datos, debe dirigirse a ti; nosotros te ayudaremos a responder.
          </p>
        </Seccion>

        <Seccion titulo="3. Qué datos tratamos">
          <Lista
            items={[
              <>
                <strong>Cuenta:</strong> nombre, correo electrónico, contraseña (no se guarda en texto legible), plan,
                fecha de vencimiento de la prueba y, si lo activas, el factor de autenticación en dos pasos.
              </>,
              <>
                <strong>Empresas que administras:</strong> RUT, razón social, giro, dirección y ciudad.
              </>,
              <>
                <strong>Contabilidad:</strong> documentos de compras y ventas (incluidos RUT y razón social de
                proveedores y clientes, y montos), plan de cuentas, asientos, pagos y declaraciones marcadas.
              </>,
              <>
                <strong>Remuneraciones:</strong> RUT, nombre, cargo, sueldo, AFP, sistema de salud, fecha de ingreso,
                asistencia y liquidaciones de los trabajadores que registres.
              </>,
              <>
                <strong>Datos técnicos:</strong> la cookie de sesión que te mantiene conectado.
              </>,
            ]}
          />
          <p>
            Algunos de estos datos, como los sueldos o el sistema de salud de un trabajador, son especialmente delicados.
            Cárgalos solo si los necesitas y trátalos con el cuidado que corresponde.
          </p>
        </Seccion>

        <Seccion titulo="4. Para qué los usamos">
          <Lista
            items={[
              'Prestarte el servicio: guardar y calcular tu información contable y mostrártela.',
              'Administrar tu cuenta, tu período de prueba y tu plan.',
              'Mantener la seguridad de la plataforma y atender tus consultas de soporte.',
            ]}
          />
          <p>
            No vendemos tus datos, no los usamos para publicidad y no hacemos perfiles comerciales con ellos.
          </p>
        </Seccion>

        <Seccion titulo="5. Con quién los compartimos">
          <p>Usamos proveedores de infraestructura para operar la plataforma:</p>
          <Lista
            items={[
              <>
                <strong>Supabase:</strong> base de datos y autenticación.
              </>,
              <>
                <strong>Vercel:</strong> alojamiento de la aplicación.
              </>,
            ]}
          />
          <p>
            Estos proveedores tratan los datos por cuenta nuestra, para el funcionamiento técnico del servicio. Pueden
            operar infraestructura fuera de Chile, por lo que tus datos podrían procesarse en otros países.
          </p>
          <p>
            Para mostrar la UF, la UTM, el dólar y el euro, nuestro servidor consulta servicios públicos de indicadores
            económicos. En esas consultas no enviamos datos de usuarios, empresas ni trabajadores.
          </p>
          <p>
            Fuera de lo anterior, solo entregaremos datos si una autoridad competente lo exige conforme a la ley.
          </p>
        </Seccion>

        <Seccion titulo="6. Cuánto tiempo los conservamos">
          <Lista
            items={[
              'Mientras tu cuenta esté activa.',
              'Si tu período de prueba vence y no regularizas tu plan, puedes ver y exportar tu información, pero no editarla. Pasados 90 días desde el vencimiento, la cuenta queda elegible para eliminación.',
              'Puedes pedir la eliminación de tu cuenta y de los datos asociados escribiéndonos al correo de contacto.',
            ]}
          />
          <p>
            Recuerda que la normativa tributaria exige a los contribuyentes conservar su documentación por plazos
            determinados. Antes de pedir una eliminación, exporta lo que necesites.
          </p>
        </Seccion>

        <Seccion titulo="7. Cómo protegemos tus datos">
          <Lista
            items={[
              'Las conexiones a la plataforma van cifradas (HTTPS).',
              'Cada contador solo accede a las empresas y datos de su propia cuenta.',
              'Puedes activar la autenticación en dos pasos desde la sección Seguridad.',
              'El administrador de la plataforma usa su acceso para gestionar cuentas, planes y soporte. Solo accede a datos contables por necesidad técnica o a petición tuya.',
            ]}
          />
          <p>
            Ningún sistema es completamente infalible. Si detectáramos una brecha de seguridad que afecte tus datos, te
            avisaríamos conforme a la ley.
          </p>
        </Seccion>

        <Seccion titulo="8. Tus derechos">
          <p>
            Puedes pedirnos acceso a tus datos, que los rectifiquemos si son inexactos, que los eliminemos, que dejemos
            de usarlos para un fin determinado o que te los entreguemos en un formato que puedas llevar a otro servicio,
            cuando la ley lo permita. Escríbenos a{' '}
            <a href={`mailto:${CORREO}`} className={ENLACE}>
              {CORREO}
            </a>{' '}
            indicando qué necesitas, y te responderemos dentro de los plazos que establezca la ley.
          </p>
        </Seccion>

        <Seccion titulo="9. Cookies">
          <p>
            Usamos solo la cookie de sesión que necesita el inicio de sesión para funcionar. No usamos cookies de
            publicidad ni de análisis de comportamiento.
          </p>
        </Seccion>

        <Seccion titulo="10. Uso profesional">
          <p>
            iContabilidad está pensada para contadores y microempresarios mayores de edad. No está dirigida a menores.
          </p>
        </Seccion>

        <Seccion titulo="11. Marco legal y cambios a esta política">
          <p>
            Tratamos los datos conforme a la legislación chilena sobre protección de datos personales: hoy, la Ley N°
            19.628, y, cuando entren en vigencia el 15 de octubre de 2027, las modificaciones de la Ley N° 21.719. Si
            esta política cambia de forma relevante, actualizaremos la fecha de arriba y, cuando corresponda, te lo
            avisaremos dentro de la plataforma.
          </p>
        </Seccion>
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto w-full max-w-3xl px-6 py-6 text-sm text-muted">
          iContabilidad, un producto de ClauNet ·{' '}
          <Link href="/" className={ENLACE}>
            Volver al inicio
          </Link>
        </div>
      </footer>
    </div>
  )
}
