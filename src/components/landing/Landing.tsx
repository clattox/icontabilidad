import Image from 'next/image'
import Link from 'next/link'

const FOCO =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]'
const CONTENEDOR = 'mx-auto w-full max-w-6xl px-6 lg:px-10'
const BOTON = `inline-flex whitespace-nowrap items-center justify-center rounded-control bg-brand px-5 py-2.5 text-md font-medium text-white transition-colors hover:bg-brand-hover active:bg-brand-hover ${FOCO}`
const ENLACE = `whitespace-nowrap text-md font-medium text-ink underline-offset-4 transition-colors hover:text-brand hover:underline ${FOCO}`
const TITULO = 'font-semibold text-ink text-4xl sm:text-5xl leading-[1.08]'

const MODULOS = [
  { nombre: 'Libro de Compras y Ventas', detalle: 'Importa desde el SII' },
  { nombre: 'Propuesta F29', detalle: 'IVA mensual' },
  { nombre: 'Caja Americano', detalle: 'Movimientos' },
  { nombre: 'Libro Mayor y Libro Diario', detalle: 'Por cuenta' },
  { nombre: 'Balance General', detalle: 'Estado de resultados' },
  { nombre: 'Resumen Mensual', detalle: 'Doce meses' },
  { nombre: 'Remuneraciones', detalle: 'Liquidaciones' },
  { nombre: 'Certificado de Honorarios', detalle: 'Por persona' },
]

export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-surface">
        <div className={`${CONTENEDOR} flex h-16 items-center justify-between`}>
          <Link href="/" aria-label="iContabilidad, inicio" className={`flex items-center gap-3 rounded-control ${FOCO}`}>
            <Image
              src="/icons/icon-192x192.png"
              alt=""
              width={32}
              height={32}
              className="rounded-control"
            />
            <span className="hidden font-semibold text-ink sm:inline">iContabilidad</span>
          </Link>
          <nav className="flex items-center gap-4 sm:gap-5" aria-label="Principal">
            <Link href="/auth/login" className={ENLACE}>
              Iniciar sesión
            </Link>
            <Link href="/auth/register" className={BOTON}>
              Probar gratis
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section
          className={`${CONTENEDOR} grid items-center gap-12 py-12 lg:min-h-[calc(100svh-4rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,500px)] lg:gap-16 lg:py-14`}
        >
          <div className="min-w-0">
            <h1 className="min-w-0 text-4xl font-semibold leading-[1.05] text-ink sm:text-5xl lg:text-[3.25rem] [overflow-wrap:break-word]">
              Contabilidad ordenada para microempresas chilenas
            </h1>
            <p className="mt-5 max-w-md text-lg text-muted">
              Libros, F29 y remuneraciones juntos, con importación de archivos del SII.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-6">
              <Link href="/auth/register" className={BOTON}>
                Probar 30 días gratis
              </Link>
              <Link href="/auth/login" className={ENLACE}>
                Iniciar sesión
              </Link>
            </div>
          </div>

          <div className="w-full max-w-[400px] justify-self-center sm:max-w-[460px] lg:max-w-[500px] lg:justify-self-end">
            <Image
              src="/nubi.png"
              alt="Nubi, la nube con anteojos de iContabilidad, junto a una calculadora y un documento con gráfico de barras"
              width={1000}
              height={661}
              priority
              sizes="(min-width: 1024px) 500px, (min-width: 640px) 460px, 80vw"
              className="h-auto w-full"
            />
          </div>
        </section>

        <section
          className={`${CONTENEDOR} grid gap-10 py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:py-20`}
        >
          <h2 className={TITULO}>Todo el ciclo contable en un solo lugar</h2>
          <ul className="divide-y divide-border self-start rounded-card border border-border bg-surface">
            {MODULOS.map((m) => (
              <li
                key={m.nombre}
                className="px-5 py-4 sm:flex sm:items-baseline sm:justify-between sm:gap-6"
              >
                <span className="font-medium text-ink">{m.nombre}</span>
                <span className="mt-1 block text-sm text-muted sm:mt-0 sm:text-right">
                  {m.detalle}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="border-y border-border bg-surface">
          <div className={`${CONTENEDOR} grid gap-10 py-16 lg:grid-cols-3 lg:gap-0 lg:py-20`}>
            <h2 className={`${TITULO} lg:pr-12`}>Descarga del SII, sube el archivo</h2>
            <div className="lg:border-l lg:border-border lg:px-12">
              <h3 className="text-xl font-semibold text-ink">Compras</h3>
              <p className="mt-3 text-md text-muted">
                Sube el detalle del Registro de Compras y Ventas.
              </p>
            </div>
            <div className="lg:border-l lg:border-border lg:pl-12">
              <h3 className="text-xl font-semibold text-ink">Ventas</h3>
              <p className="mt-3 text-md text-muted">
                Si solo hay resumen mensual, se registra un total por tipo de documento.
              </p>
            </div>
          </div>
        </section>

        <section
          className={`${CONTENEDOR} grid items-center gap-10 py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:py-20`}
        >
          <h2 className="font-semibold leading-none text-ink">
            <span className="block text-8xl sm:text-9xl">30</span>
            <span className="mt-3 block text-4xl sm:text-5xl">días de prueba gratis</span>
          </h2>
          <div>
            <ul className="divide-y divide-border border-y border-border text-lg text-ink">
              <li className="py-4">Hasta 3 empresas durante la prueba.</li>
              <li className="py-4">
                Si la prueba vence, tu información queda disponible para ver y exportar.
              </li>
              <li className="py-4">Verificación en dos pasos opcional para tu cuenta.</li>
            </ul>
            <div className="mt-8">
              <Link href="/auth/register" className={BOTON}>
                Crear mi cuenta
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface">
        <div
          className={`${CONTENEDOR} flex flex-col gap-6 py-10 sm:flex-row sm:items-center sm:justify-between`}
        >
          <div className="flex items-center gap-3">
            <Image
              src="/icons/icon-192x192.png"
              alt=""
              width={28}
              height={28}
              className="rounded-control"
            />
            <span className="text-sm text-muted">iContabilidad, un producto de ClauNet</span>
          </div>
          <nav className="flex items-center gap-5" aria-label="Enlaces del pie de página">
            <Link href="/auth/login" className={ENLACE}>
              Iniciar sesión
            </Link>
            <Link href="/auth/register" className={ENLACE}>
              Crear cuenta
            </Link>
            <Link href="/privacidad" className={ENLACE}>
              Privacidad
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
