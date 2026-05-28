'use client';

import { useTheaterStore } from '@/lib/theater/store';
import { useTranslations } from 'next-intl';
import { Loader, CheckCircle2, Circle } from 'lucide-react';
import { useMemo, useState } from 'react';

export function TaskPanel() {
  const t = useTranslations('theater');
  const tasksMap = useTheaterStore((s) => s.tasks);
  const employees = useTheaterStore((s) => s.employees);
  const highlightEmployee = useTheaterStore((s) => s.highlightEmployee);
  const [openSections, setOpenSections] = useState({ in_progress: true, completed: true, pending: true });

  const groups = useMemo(() => {
    const all = Object.values(tasksMap);
    return {
      in_progress: all.filter((x) => x.status === 'in_progress'),
      completed: all.filter((x) => x.status === 'completed'),
      pending: all.filter((x) => x.status === 'pending'),
    };
  }, [tasksMap]);

  const sectionMeta = [
    { key: 'in_progress' as const, icon: Loader, label: t('tasks.inProgress') },
    { key: 'completed' as const, icon: CheckCircle2, label: t('tasks.completed') },
    { key: 'pending' as const, icon: Circle, label: t('tasks.pending') },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '12px 10px', gap: 8 }}>
      <h2 style={{ fontSize: 'var(--theater-text-md)', margin: 0, color: 'var(--theater-ink)' }}>
        {t('tasks.title')}
      </h2>
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {sectionMeta.map(({ key, icon: Icon, label }) => {
          const group = groups[key];
          const isOpen = openSections[key];
          return (
            <section key={key}>
              <button
                type="button"
                onClick={() => setOpenSections((s) => ({ ...s, [key]: !s[key] }))}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--theater-ink-muted)',
                  fontSize: 'var(--theater-text-sm)',
                  cursor: 'pointer',
                  width: '100%',
                  padding: '4px 0',
                }}
              >
                <Icon size={14} />
                <span>{label}</span>
                <span style={{ marginLeft: 'auto', color: 'var(--theater-ink-faint)' }}>({group.length})</span>
              </button>
              {isOpen && (
                <div>
                  {group.length === 0 ? (
                    <div style={{ color: 'var(--theater-ink-faint)', fontSize: 'var(--theater-text-sm)', padding: '8px 12px' }}>
                      {t('tasks.empty')}
                    </div>
                  ) : (
                    group.map((task) => {
                      const owner = employees[task.assignedToEmployeeId];
                      return (
                        <div
                          key={task.id}
                          className="theater-task-card"
                          onClick={() => highlightEmployee(task.assignedToEmployeeId)}
                        >
                          <div style={{ fontSize: 'var(--theater-text-sm)', marginBottom: 4 }}>{task.title}</div>
                          {owner ? (
                            <div style={{ fontSize: 'var(--theater-text-xs)', color: 'var(--theater-ink-muted)' }}>
                              {owner.name}
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
