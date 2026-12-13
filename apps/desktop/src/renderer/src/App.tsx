import { useEffect, useRef, useState } from 'react';
import { BarraLateral } from './componentes/BarraLateral';
import { Logo } from './componentes/Marca';
import { CapturaRapida } from './componentes/CapturaRapida';
import { SECCIONES, useSeccion, type Seccion } from './lib/navegacion';
import { entrar, useEstadoSesion } from './lib/sesion';
import { Ajustes } from './paginas/Ajustes';
import { Calendario } from './paginas/Calendario';
import { Entrar } from './paginas/Entrar';
import { Habitos } from './paginas/Habitos';
import { Inicio } from './paginas/Inicio';
import { Notas } from './paginas/Notas';
import { Noticias } from './paginas/Noticias';
import { Progreso } from './paginas/Progreso';
import { Tareas } from './paginas/Tareas';
import { AvisosTareas } from './componentes/AvisosTareas';

export interface PropsPagina {
  onCapturar: () => void;
}

const PAGINAS: Record<Seccion, (props: PropsPagina) => React.ReactNode> = {
  inicio: Inicio,
  tareas: Tareas,
  calendario: Calendario,
  habitos: Habitos,
  noticias: Noticias,
  notas: Notas,
  progreso: Progreso,
  ajustes: Ajustes,
};

/**
 * Sin sesión, la pantalla de entrada. Si el servidor solo ofrece el modo local (sin Google
 * configurado), se entra solo, sin pantalla. Con Google, la pantalla deja elegir.
 */
export function App() {
  const { data: estado, isLoading, refetch } = useEstadoSesion();
  const [entrandoSolo, setEntrandoSolo] = useState(false);
  const intentado = useRef(false);

  useEffect(() => {
    if (estado?.conectado && estado.local && !estado.google && !estado.conSesion && !intentado.current) {
      intentado.current = true;
      setEntrandoSolo(true);
      void entrar('local').finally(() => setEntrandoSolo(false));
    }
  }, [estado]);

  if (isLoading || entrandoSolo) return <Arranque />;
  if (!estado?.conSesion) return <Entrar estado={estado} onReintentar={() => void refetch()} />;
  return <Principal />;
}

function Arranque() {
  return (
    <div className="grid h-full place-items-center bg-fondo">
      <div className="animate-latido">
        <Logo tamano={56} />
      </div>
    </div>
  );
}

function Principal() {
  const [seccion, ir] = useSeccion();
  const [capturaAbierta, setCapturaAbierta] = useState(false);
  // Enlace directo a la captura con un texto: #/inicio?captura=Dentista%20el%20martes
  const [textoInicial, setTextoInicial] = useState(
    () => new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('captura') ?? '',
  );
  useEffect(() => {
    if (textoInicial) setCapturaAbierta(true);
  }, [textoInicial]);

  // Atajos: ⌘K captura rápida, ⌘1…⌘8 cambian de sección.
  useEffect(() => {
    const alPulsar = (evento: KeyboardEvent) => {
      if (!(evento.metaKey || evento.ctrlKey)) return;
      if (evento.key.toLowerCase() === 'k') {
        evento.preventDefault();
        setCapturaAbierta((abierta) => !abierta);
        return;
      }
      const posicion = Number(evento.key);
      const destino = SECCIONES[posicion - 1];
      if (destino && posicion >= 1 && posicion <= SECCIONES.length) {
        evento.preventDefault();
        ir(destino);
      }
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [ir]);

  const Pagina = PAGINAS[seccion];
  return (
    <div className="flex h-full">
      <BarraLateral seccion={seccion} onIr={ir} />
      <main className="relative min-w-0 flex-1 overflow-y-auto">
        {/* Resplandor cálido en la parte superior */}
        <div
          className="pointer-events-none absolute top-0 right-0 left-0 h-[420px]"
          style={{ background: 'radial-gradient(ellipse 70% 100% at 30% -20%, rgba(255,170,70,0.07), transparent 70%)' }}
        />
        <div key={seccion} className="relative mx-auto max-w-[1720px] pb-12">
          <Pagina onCapturar={() => setCapturaAbierta(true)} />
        </div>
      </main>
      <AvisosTareas />
      <CapturaRapida
        abierta={capturaAbierta}
        textoInicial={textoInicial}
        onCerrar={() => {
          setCapturaAbierta(false);
          setTextoInicial('');
        }}
      />
    </div>
  );
}
