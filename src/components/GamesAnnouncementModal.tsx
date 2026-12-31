import { Gamepad2, Hand, Keyboard, Sparkles, Trophy, Zap } from 'lucide-react';
import { assetUrl } from '../lib/format';
import { Modal } from './ui';

/** Data limite de exibição do anúncio: 06/01/2027 às 23:59:59 (horário de Brasília) */
const ANNOUNCEMENT_EXPIRES_AT = new Date('2027-01-06T23:59:59-03:00').getTime();

export function isGamesAnnouncementActive(courseTitle?: string | null): boolean {
  if (!courseTitle) return false;
  if (Date.now() > ANNOUNCEMENT_EXPIRES_AT) return false;
  const normalized = courseTitle
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return normalized.includes('informatica');
}

interface GamesAnnouncementModalProps {
  open: boolean;
  onClose: () => void;
  onGoToGames?: () => void;
}

export default function GamesAnnouncementModal({ open, onClose, onGoToGames }: GamesAnnouncementModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Novidade no Curso de Informática!"
      size="lg"
      footer={
        <>
          {onGoToGames && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                onClose();
                onGoToGames();
              }}
            >
              <Gamepad2 className="h-4 w-4" /> Ir para os jogos
            </button>
          )}
          <button type="button" className="btn-primary px-6" onClick={onClose}>
            OK
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-sky-400/30 bg-sky-500/10 p-3.5 text-sm text-sky-100">
          <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
          <div>
            <p className="font-semibold text-white">Chegaram duas novas ferramentas de digitação para você praticar!</p>
            <p className="mt-0.5 text-xs text-slate-300">
              Agora, além das aulas, você pode treinar a posição correta dos dedos e disputar o ranking de velocidade com
              a turma — tudo direto aqui na página do curso.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {/* Novidade 1: Posição dos Dedos */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onGoToGames?.();
            }}
            className="group cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-navy-950/60 text-left transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-sky-400/50"
          >
            <div className="relative aspect-video overflow-hidden bg-navy-950">
              <img
                src={assetUrl('/images/game-finger-tutor.jpg')}
                alt="Capa do Treino Guiado de Posição dos Dedos"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <span className="badge absolute left-2.5 top-2.5 bg-navy-950/85 text-sky-300 ring-1 ring-sky-400/40 backdrop-blur-sm">
                <Hand className="h-3 w-3" /> Treino Guiado
              </span>
            </div>
            <div className="p-3.5">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-white transition-colors group-hover:text-sky-300">
                <Keyboard className="h-4 w-4 text-sky-400" /> Posição dos Dedos
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Aprenda a digitar sem olhar para o teclado com <strong>5 lições progressivas</strong>, teclado ABNT2
                colorido por dedo, guia das duas mãos em tempo real e destaque nas teclas guia <strong>F</strong> e{' '}
                <strong>J</strong>.
              </p>
            </div>
          </button>

          {/* Novidade 2: Defesa de Digitação */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onGoToGames?.();
            }}
            className="group cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-navy-950/60 text-left transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-sky-400/50"
          >
            <div className="relative aspect-video overflow-hidden bg-navy-950">
              <img
                src={assetUrl('/images/game-typing-defense.jpg')}
                alt="Capa do Jogo Defesa de Digitação"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <span className="badge absolute left-2.5 top-2.5 bg-navy-950/85 text-amber-300 ring-1 ring-amber-400/40 backdrop-blur-sm">
                <Trophy className="h-3 w-3" /> Ranking da Turma
              </span>
            </div>
            <div className="p-3.5">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-white transition-colors group-hover:text-sky-300">
                <Zap className="h-4 w-4 text-amber-400" /> Defesa de Digitação
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Destrua as palavras espaciais que avançam em direção à sua nave, enfrente <strong>Chefões</strong> a
                partir da Onda 4, use <strong>3 Pulsos EMP</strong> e suba no <strong>Ranking da Turma</strong>!
              </p>
            </div>
          </button>
        </div>

        <p className="text-center text-xs text-slate-400">
          Role até o final desta página para acessar a seção <strong className="text-slate-200">Área de Jogos e Treino de Digitação</strong>.
        </p>
      </div>
    </Modal>
  );
}
