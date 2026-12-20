import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import Logo from '../components/Logo';

export default function NotFoundPage() {
  return (
    <div className="circuit-bg grid min-h-dvh place-items-center px-4">
      <div className="text-center">
        <Logo stacked size={56} className="mb-8" />
        <Compass className="mx-auto mb-3 h-10 w-10 text-sky-400" />
        <h1 className="text-2xl font-bold">Página não encontrada</h1>
        <p className="mt-2 text-slate-400">O endereço acessado não existe ou foi movido.</p>
        <Link to="/" className="btn-primary mt-6">
          Voltar ao início
        </Link>
      </div>
    </div>
  );
}
