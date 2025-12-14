import type { Profile } from '../types/jobs';

type SidebarUserProps = {
  profile: Profile | null;
  loading?: boolean;
};

const initialsFromName = (name?: string) => {
  if (!name) return 'NU';
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '';
  const init = `${first}${last}` || first || 'NU';
  return init.toUpperCase();
};

export default function SidebarUser({ profile, loading }: SidebarUserProps) {
  const displayName = profile?.displayName || 'Nome do Usuário';
  const email = profile?.email || 'usuario@conduit.app';
  const photoUrl = profile?.photoUrl;

  return (
    <div className="mt-auto px-5 py-5 border-t border-slate-200 flex items-center gap-3">
      <div className="h-12 w-12 rounded-full bg-slate-200 flex items-center justify-center overflow-hidden text-slate-600 font-semibold">
        {photoUrl && !loading ? (
          <img src={photoUrl} alt={displayName} className="h-full w-full object-cover" />
        ) : (
          <span>{initialsFromName(displayName)}</span>
        )}
      </div>
      <div className="flex flex-col min-w-0">
        <span className="text-sm font-semibold text-slate-800 truncate">
          {loading ? 'Carregando...' : displayName}
        </span>
        <span className="text-xs text-slate-500 truncate">{loading ? ' ' : email}</span>
      </div>
    </div>
  );
}
