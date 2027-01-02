import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer, X } from 'lucide-react';
import { downloadClassRosterPdf, sortStudentsByOrder } from '@/lib/classPdf';
import { splitPersonName } from '@/lib/mailHelpers';
import { displayIdentifier, type ClassInfo, type Profile } from '@/types';

export type RosterTrackFilter = 'all' | 'ecole' | 'renforcement';

export function ClassRosterA4Modal({
  cls,
  students,
  initialTrack = 'all',
  onClose,
}: {
  cls: ClassInfo;
  students: Profile[];
  initialTrack?: RosterTrackFilter;
  onClose: () => void;
}) {
  const [trackFilter, setTrackFilter] = useState<RosterTrackFilter>(initialTrack);

  const classStudents = useMemo(
    () => students.filter((s) => s.class_id === cls.id),
    [students, cls.id],
  );

  const filteredStudents = useMemo(() => {
    const base =
      trackFilter === 'ecole'
        ? classStudents.filter((s) => s.track !== 'renforcement')
        : trackFilter === 'renforcement'
          ? classStudents.filter((s) => s.track === 'renforcement')
          : classStudents;
    return sortStudentsByOrder(base);
  }, [classStudents, trackFilter]);

  const ecoleCount = useMemo(
    () => classStudents.filter((s) => s.track !== 'renforcement').length,
    [classStudents],
  );
  const reinfCount = classStudents.length - ecoleCount;

  const trackSuffix =
    trackFilter === 'ecole' ? 'Cours' : trackFilter === 'renforcement' ? 'Avancé' : 'Toutes voies';

  const todayFormatted = useMemo(
    () =>
      new Intl.DateTimeFormat('fr-FR', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }).format(new Date()),
    [],
  );

  const handlePrint = (): void => {
    window.print();
  };

  return createPortal(
    <div
      className="a4-reader-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Tableau A4 des élèves — ${cls.name}`}
    >
      <header className="a4-reader-toolbar no-print">
        <div className="a4-reader-toolbar-left">
          <strong>Lecteur A4 · {cls.name}</strong>
          <span>
            {filteredStudents.length} élève{filteredStudents.length > 1 ? 's' : ''} · {trackSuffix}
          </span>
        </div>

        <div className="a4-reader-track-tabs" role="tablist" aria-label="Filtrer par voie">
          <button
            type="button"
            role="tab"
            aria-selected={trackFilter === 'all'}
            className={trackFilter === 'all' ? 'is-active' : ''}
            onClick={() => setTrackFilter('all')}
          >
            Tous ({classStudents.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={trackFilter === 'ecole'}
            className={trackFilter === 'ecole' ? 'is-active' : ''}
            onClick={() => setTrackFilter('ecole')}
          >
            Cours ({ecoleCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={trackFilter === 'renforcement'}
            className={trackFilter === 'renforcement' ? 'is-active' : ''}
            onClick={() => setTrackFilter('renforcement')}
          >
            Avancé ({reinfCount})
          </button>
        </div>

        <div className="a4-reader-actions">
          <button
            type="button"
            className="btn btn-small"
            onClick={() =>
              downloadClassRosterPdf(
                trackFilter === 'all' ? cls.name : `${cls.name} - ${trackSuffix}`,
                filteredStudents,
              )
            }
          >
            <Download size={14} /> PDF
          </button>
          <button type="button" className="btn btn-small" onClick={handlePrint}>
            <Printer size={14} /> Imprimer
          </button>
          <button
            type="button"
            className="icon-btn a4-close-btn"
            aria-label="Fermer le lecteur A4"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
      </header>

      <div className="a4-reader-stage" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <article className="a4-paper-sheet" aria-label={`Fiche de classe ${cls.name}`}>
          <div className="a4-paper-head">
            <div>
              <div className="a4-school-label">CSSE-SADA TAMIMOU WANE</div>
              <h1 className="a4-class-title">Classe : {cls.name}</h1>
              <div className="a4-class-meta">
                <span>Liste des élèves</span>
                <span aria-hidden="true">·</span>
                <span>{trackSuffix}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {filteredStudents.length} élève{filteredStudents.length > 1 ? 's' : ''}
                </span>
              </div>
            </div>
            <div className="a4-paper-date">
              <small>Édité le</small>
              <strong>{todayFormatted}</strong>
            </div>
          </div>

          <div className="a4-table-scroll">
            <table className="a4-roster-table">
              <thead>
                <tr>
                  <th className="a4-col-num">N°</th>
                  <th>Prénom</th>
                  <th>Nom</th>
                  <th className="a4-col-id">Identifiant</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="a4-empty-cell">
                      Aucun élève inscrit dans cette sélection.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((student, index) => {
                    const { firstNames, lastName } = splitPersonName(student.full_name);
                    return (
                      <tr key={student.id}>
                        <td className="a4-col-num tabular-nums">
                          {String(index + 1).padStart(2, '0')}
                        </td>
                        <td>{firstNames || '—'}</td>
                        <td className="a4-lastname-cell">{lastName || '—'}</td>
                        <td className="a4-col-id tabular-nums">
                          {displayIdentifier(student)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <footer className="a4-paper-foot">
            <span>CSSE-SADA TAMIMOU WANE — {cls.name}</span>
            <span className="tabular-nums">
              Effectif : {filteredStudents.length}
            </span>
          </footer>
        </article>
      </div>
    </div>,
    document.body,
  );
}
