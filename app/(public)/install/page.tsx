import Link from "next/link";
import { Mascot } from "@/ui/brand/Mascot";

export const metadata = { title: "Instalar" };

export default function InstallPage() {
  return (
    <main className="auth">
      <div className="auth-card card">
        <Mascot size={64} />
        <h1>Pon MathQuest en tu pantalla de inicio</h1>
        <h2>iPad o iPhone (Safari)</h2>
        <ol>
          <li>Abre MathQuest en <strong>Safari</strong>.</li>
          <li>Toca el botón <strong>Compartir</strong> (un cuadrado con una flecha).</li>
          <li>Elige <strong>Añadir a pantalla de inicio</strong> y después <strong>Añadir</strong>.</li>
          <li>Abre MathQuest desde su nuevo icono e inicia sesión una vez.</li>
        </ol>
        <h2>Android u ordenador (Chrome, Edge)</h2>
        <ol>
          <li>Abre el menú del navegador.</li>
          <li>Elige <strong>Instalar aplicación</strong> o <strong>Añadir a pantalla de inicio</strong>.</li>
        </ol>
        <p className="muted">Si se corta la conexión, tus respuestas esperan en el dispositivo y se envían cuando vuelvas a tener conexión.</p>
        <Link className="btn secondary" href="/login">Volver a iniciar sesión</Link>
      </div>
    </main>
  );
}
