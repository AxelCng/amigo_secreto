import Link from 'next/link'

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="p-6 flex justify-between items-center max-w-6xl mx-auto w-full">
        <div className="text-2xl font-bold">
          🎁 <span className="text-emerald-700">Amigo Secreto</span>
        </div>
        <div className="flex gap-3">
          <Link href="/login" className="btn-ghost">
            Iniciar sesión
          </Link>
          <Link href="/register" className="btn-primary text-sm !px-4 !py-2">
            Registrarse
          </Link>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1 flex items-center justify-center px-6">
        <div className="max-w-4xl mx-auto text-center">
          <div className="text-7xl mb-6 animate-bounce-slow">🎄</div>
          <h1 className="text-5xl md:text-6xl font-extrabold mb-6 bg-gradient-to-r from-emerald-700 via-red-600 to-amber-600 bg-clip-text text-transparent">
            Amigo Secreto
          </h1>
          <p className="text-xl text-slate-600 mb-10 max-w-2xl mx-auto leading-relaxed">
            Organiza el intercambio de regalos con tu equipo de trabajo.
            Sorteo automático, wishlists, mensajes anónimos y seguimiento de regalos.
            ¡Todo en un solo lugar!
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center mb-16">
            <Link href="/register" className="btn-primary text-lg !px-8 !py-4">
              🚀 Empezar ahora
            </Link>
            <Link href="/login" className="btn-secondary text-lg !px-8 !py-4">
              Ya tengo cuenta
            </Link>
          </div>

          {/* Features */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-5xl mx-auto">
            <FeatureCard
              emoji="🎲"
              title="Sorteo automático"
              description="Asignación aleatoria justa. Nadie sabe quién le toca hasta el momento."
            />
            <FeatureCard
              emoji="📝"
              title="Wishlists"
              description="Cada persona carga lo que le gustaría recibir. Tu amigo secreto lo ve."
            />
            <FeatureCard
              emoji="💬"
              title="Mensajes anónimos"
              description="Envía pistas y mensajes sin revelar tu identidad."
            />
            <FeatureCard
              emoji="🎁"
              title="Seguimiento"
              description="Lleva el control de tu regalo: planeando, comprado, envuelto, entregado."
            />
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="p-6 text-center text-slate-400 text-sm">
        Hecho con ❤️ para el equipo · {new Date().getFullYear()}
      </footer>
    </div>
  )
}

function FeatureCard({
  emoji,
  title,
  description,
}: {
  emoji: string
  title: string
  description: string
}) {
  return (
    <div className="card-hover text-center">
      <div className="text-4xl mb-3">{emoji}</div>
      <h3 className="font-bold text-lg mb-2 text-slate-800">{title}</h3>
      <p className="text-slate-500 text-sm">{description}</p>
    </div>
  )
}
