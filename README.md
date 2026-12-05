# 🎁 Amigo Secreto

Web app para organizar el Amigo Secreto con tu equipo: sorteo automático, wishlists, mensajes anónimos, tracking privado de regalos y revelación final.

## 🚀 Configuración paso a paso

### 1. Configurar Supabase

1. Entrá a tu proyecto en [Supabase](https://supabase.com/dashboard).
2. En **Authentication → Providers → Email**:
   - Asegurate de tener **Confirm email** DESACTIVADO (para que la gente se registre solo con nombre, apellido y contraseña sin confirmar correo).
3. En **SQL Editor → New Query**:
   - Copiá y ejecutá todo el contenido de [`supabase/schema.sql`](./supabase/schema.sql).
   - Si el proyecto ya estaba configurado, ejecutá [`supabase/migrations/20261205000000_undo_group_draw.sql`](./supabase/migrations/20261205000000_undo_group_draw.sql) para habilitar la opción de deshacer sorteos.
4. En **Settings → API**:
   - Copiá tu **Project URL** y **anon public key**.

### 2. Variables de entorno

Copiá `.env.local.example` a `.env.local` y completá con tus claves:

```bash
cp .env.local.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=tu-anon-key-aqui
```

### 3. Instalar dependencias y correr en local

```bash
npm install
npm run dev
```

Abrí [http://localhost:3000](http://localhost:3000).

### 4. Deploy en Vercel (gratis)

1. Subí el proyecto a GitHub.
2. Importá el repo en [Vercel](https://vercel.com).
3. Agregá las variables de entorno `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. ¡Listo! Compartí el link con tu equipo.
