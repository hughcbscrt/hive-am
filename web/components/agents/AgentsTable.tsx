'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { NO_VALUE, PROVIDERS, ago, shortPath } from '@/lib/meta';
import type { Agent, Colony } from '@/lib/types';
import { Hex, RoleChip, StatusChip } from '@/components/ui';
import { CloneChip, ClonesChip } from './CloneTag';
import { useI18n } from '@/lib/i18n';

/** The Table view of /agents: one row per agent (already filtered by the page), each row opening its chat. */
export function AgentsTable({ list, colonies }: { list: Agent[]; colonies: Colony[] }) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <div className="card table-scroll">
      <table className="table">
        <thead><tr><th>{t('agents.col.agent')}</th><th>{t('agents.col.providerModel')}</th><th>{t('form.colony')}</th><th>{t('colony.folder')}</th><th>{t('agents.col.status')}</th><th>{t('agents.col.updated')}</th></tr></thead>
        <tbody>
          {list.map((a) => {
            const open = () => router.push(`/agents/${a.id}`);
            const c = colonies.find((x) => x.id === a.colony_id);
            return (
            <tr key={a.id} className="row-link" tabIndex={0} aria-label={t('cx.openAgent', { name: a.name })} onClick={open}
              onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); } }}>
              <td><div className="name-cell"><Hex agent={a} /><div><b><Link href={`/agents/${a.id}`} onClick={(e) => e.stopPropagation()}>{a.name}</Link> <CloneChip agent={a} link /><ClonesChip agent={a} /></b><span>{a.description || (a.role === 'orchestrator' ? t('agents.orchestratorLine', { count: a.worker_ids.length }) : t('role.worker'))}</span></div></div></td>
              <td><div className="fw-600">{PROVIDERS[a.provider].label}</div><span className="muted small">{a.model || t('model.cliDefault')}</span></td>
              <td>{c ? <span className="chip"><i className="cdot cx-chip-dot" style={{ background: c.color || 'var(--honey)' }} />{c.name}</span> : <span className="muted small">{NO_VALUE}</span>}</td>
              <td className="mono muted small">{shortPath(a.effective.cwd)}{a.effective.inherited.includes('cwd') ? ' ·' : ''}{a.effective.inherited.includes('cwd') && <span className="muted"> {t('agents.colonyWord')}</span>}</td>
              <td><div className="row gap-s wrap"><RoleChip role={a.role} /><StatusChip status={a.status} /></div></td>
              <td className="muted small">{ago(a.updated_at)}</td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
