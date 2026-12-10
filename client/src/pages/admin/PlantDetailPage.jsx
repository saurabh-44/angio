import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Camera,
  ArrowLeft,
  Download,
  ExternalLink,
  Eye,
  Leaf,
  Loader2,
  MapPin,
  QrCode,
  Ruler,
  Sprout,
  Stethoscope,
  User,
  Wind,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton.jsx';
import EmptyState from '@/components/EmptyState.jsx';
import PlantLocationMap from '@/components/PlantLocationMap.jsx';
import PhotoCapture from '@/components/PhotoCapture.jsx';
import AuthedImg from '@/components/AuthedImg.jsx';
import DownloadLink from '@/components/DownloadLink.jsx';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.jsx';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet.jsx';
import { Input } from '@/components/ui/input.jsx';
import { Label } from '@/components/ui/label.jsx';
import { Button } from '@/components/ui/button.jsx';
import { HEALTH_OPTIONS } from '@/components/HealthBadge.jsx';
import { useToast } from '@/components/ui/toast.jsx';
import { usePlant, useUpdatePlant } from '@/queries/plants.js';
import { useMaintenance, useCreateMaintenance } from '@/queries/maintenance.js';
import { useSpeciesList } from '@/queries/species.js';
import { ApiError } from '@/lib/api.js';
import {
  formatCo2Tonnes,
  formatDate,
  formatDbh,
  formatGeo,
  formatHeight,
  formatRelative,
} from '@/lib/format.js';
import { cn } from '@/lib/utils';
import { BODY_FONT, HEADING_FONT } from '@/components/GlassAuthScreen.jsx';
import { PageHeading } from '@/components/PageHeading.jsx';

const PLANT_STATUS = {
  alive: 'bg-[#0B5000]/10 text-[#0B5000]',
  dead: 'bg-red-100 text-red-700',
  removed: 'bg-[#E2E8F0] text-[#1E1E1E]',
};
// Keys must match the HEALTH_STATUSES enum ('healthy' | 'stressed' |
// 'diseased' | 'dying'); anything unmatched falls back to a neutral pill.
const HEALTH = {
  healthy: 'bg-[#0B5000]/10 text-[#0B5000]',
  stressed: 'bg-amber-100 text-amber-700',
  diseased: 'bg-red-100 text-red-700',
  dying: 'bg-red-100 text-red-700',
};

function humanize(s) {
  return s ? String(s).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '';
}
function Pill({ value, palette }) {
  if (!value) return null;
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-3 py-1 text-xs font-medium',
        palette[value] ?? 'bg-[#E2E8F0] text-[#1E1E1E]',
      )}
    >
      {humanize(value)}
    </span>
  );
}
function ageFromPlantedAt(plantedAt) {
  if (!plantedAt) return '—';
  const days = Math.floor((Date.now() - new Date(plantedAt).getTime()) / 86400000);
  if (days <= 0) return 'Today';
  if (days < 30) return `${days} day${days === 1 ? '' : 's'}`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months === 1 ? '' : 's'}`;
  return `${(days / 365.25).toFixed(1)} years`;
}
function DetailCard({ icon: Icon, label, children }) {
  return (
    <div className="rounded-[10px] border border-[#E2E8F0] p-3.5">
      <div className="flex items-center gap-1.5 text-xs text-[#1E1E1E]/50">
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {label}
      </div>
      <div className="mt-1 text-sm text-[#001F00]">{children}</div>
    </div>
  );
}

// Assign / change the tree's species. Picking one sets `speciesRef`, which
// is what the CO₂ service reads (a species' `co2PerYearKg`) — so this is the
// link that makes carbon estimates accurate for a tree (including the
// bulk-imported historical ones). Available to admin + the site's owner;
// the backend enforces the permission.
function SpeciesEditor({ plant }) {
  const { data } = useSpeciesList({ isActive: true, limit: 200 });
  const update = useUpdatePlant();
  const { success, error: toastError } = useToast();
  const options = data?.items ?? [];
  const currentId = plant.speciesRef?.id ?? plant.speciesRef?._id ?? '';
  const currentCo2 = plant.speciesRef?.co2PerYearKg;

  async function pick(id) {
    const sp = options.find((s) => (s.id ?? s._id) === id);
    if (!sp) return;
    try {
      await update.mutateAsync({
        id: plant.id ?? plant._id,
        patch: { speciesRef: id, species: sp.name },
      });
      success('Species updated', `Now recorded as ${sp.name}.`);
    } catch (err) {
      toastError("Couldn't update species", err instanceof ApiError ? err.message : 'Try again.');
    }
  }

  return (
    <div className="rounded-[10px] border border-[#E2E8F0] p-3.5">
      <div className="flex items-center gap-1.5 text-xs text-[#1E1E1E]/50">
        <Leaf className="h-3.5 w-3.5" aria-hidden /> Species
      </div>
      <div className="mt-1.5">
        <Select value={currentId || undefined} onValueChange={pick} disabled={update.isPending}>
          <SelectTrigger className="h-auto rounded-[10px] border-[#E2E8F0] px-3 py-2 text-sm focus:ring-0 focus:ring-offset-0">
            <SelectValue placeholder={plant.species ?? 'Set a species'} />
          </SelectTrigger>
          <SelectContent>
            {options.length === 0 ? (
              <div className="px-3 py-2 text-sm text-[#1E1E1E]/50">
                No species yet — add them on the Species page.
              </div>
            ) : (
              options.map((s) => (
                <SelectItem key={s.id ?? s._id} value={s.id ?? s._id}>
                  {s.name}
                  {s.co2PerYearKg != null && (
                    <span className="text-[#1E1E1E]/50"> · {formatCo2Tonnes(s.co2PerYearKg / 1000)} CO₂/yr</span>
                  )}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </div>
      <p className="mt-1.5 text-xs text-[#1E1E1E]/50">
        {currentCo2 != null
          ? `CO₂ estimates use ${formatCo2Tonnes(currentCo2 / 1000)}/year for this species.`
          : 'CO₂ estimates use the default 0.022 t/year. Set a per-species rate on the Species page.'}
      </p>
    </div>
  );
}

// Planting photo — display + upload/replace. Historical (bulk-imported) trees
// come in without a photo; an admin or the site incharge can add one here
// after the fact. Uploads go straight to Cloudinary (signed), then the
// returned { url, publicId } is persisted onto the plant.
function PlantPhotoEditor({ plant }) {
  const update = useUpdatePlant();
  const { success, error: toastError } = useToast();
  const [editing, setEditing] = useState(false);
  const siteId = plant.site?.id ?? plant.site?._id;
  const hasPhoto = !!plant.plantingPhoto?.url;

  async function onUploaded(uploaded) {
    // uploaded = { url, publicId } from the Cloudinary signed upload
    try {
      await update.mutateAsync({
        id: plant.id ?? plant._id,
        patch: { plantingPhoto: { url: uploaded.url, publicId: uploaded.publicId } },
      });
      success('Photo saved', 'This tree now shows a planting photo.');
      setEditing(false);
    } catch (err) {
      toastError("Couldn't save the photo", err instanceof ApiError ? err.message : 'Try again.');
    }
  }

  // Has a photo and not replacing → show it with a "Replace" affordance.
  if (hasPhoto && !editing) {
    return (
      <div className="space-y-2">
        <div className="overflow-hidden rounded-[10px] border border-[#E2E8F0]">
          <img src={plant.plantingPhoto.url} alt="Planting" className="aspect-video w-full object-cover" />
        </div>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0B5000] transition-colors hover:text-[#094200]"
        >
          <Camera className="h-3.5 w-3.5" aria-hidden /> Replace photo
        </button>
      </div>
    );
  }

  // No photo (or replacing) → upload widget. Needs a site to sign the upload.
  return (
    <div className="space-y-2 rounded-[10px] border border-dashed border-[#E2E8F0] p-4">
      <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest text-[#0B5000]">
        <Camera className="h-3.5 w-3.5" aria-hidden /> Planting photo
      </div>
      {!siteId ? (
        <p className="text-sm text-[#1E1E1E]/60">
          This tree isn't on a site yet — assign it to a site first, then add a photo.
        </p>
      ) : (
        <>
          <p className="text-sm text-[#1E1E1E]/60">
            {hasPhoto ? 'Upload a new photo to replace the current one.' : 'This tree has no photo yet. Upload one from your device.'}
          </p>
          <PhotoCapture purpose="plant" siteId={siteId} onUploaded={onUploaded} onCleared={() => {}} />
          {hasPhoto && (
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="text-xs text-[#1E1E1E]/50 hover:text-[#001F00]"
            >
              Cancel
            </button>
          )}
        </>
      )}
    </div>
  );
}

// Status + record-watering actions. Shown to the roles that reach this page
// (admin · site incharge · volunteer on their own plants). The backend
// enforces the exact permission on each update / maintenance call, so this
// is just the UI affordance.
function ManagePanel({ plant }) {
  const update = useUpdatePlant();
  const { success, error: toastError } = useToast();
  const [recording, setRecording] = useState(false);

  async function changeStatus(next) {
    if (next === plant.status) return;
    try {
      await update.mutateAsync({ id: plant.id ?? plant._id, patch: { status: next } });
      success('Status updated', `This tree is now marked ${next}.`);
    } catch (err) {
      toastError("Couldn't update status", err instanceof ApiError ? err.message : 'Try again.');
    }
  }

  return (
    <div className="space-y-3 rounded-[10px] border border-[#E2E8F0] p-3.5">
      <div className="text-xs font-medium uppercase tracking-widest text-[#0B5000]">Manage</div>
      <div className="space-y-1.5">
        <Label className="text-xs text-[#1E1E1E]/60">Status</Label>
        <Select value={plant.status} onValueChange={changeStatus} disabled={update.isPending}>
          <SelectTrigger className="h-auto rounded-[10px] border-[#E2E8F0] px-3 py-2 text-sm focus:ring-0 focus:ring-offset-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="alive">Alive</SelectItem>
            <SelectItem value="dead">Dead</SelectItem>
            <SelectItem value="removed">Removed</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {plant.status === 'alive' ? (
        <Button type="button" variant="outline" className="w-full" onClick={() => setRecording(true)}>
          <Camera className="h-4 w-4" /> Record watering
        </Button>
      ) : (
        <p className="text-xs text-[#1E1E1E]/50">
          Watering can only be recorded for a living tree.
        </p>
      )}
      <RecordMaintenanceSheet plant={plant} open={recording} onClose={() => setRecording(false)} />
    </div>
  );
}

// Inline weekly-watering form for a single tree — used from the plant detail
// so an admin / incharge / volunteer can log maintenance directly. Photo is
// required (Cloudinary signed upload); measurements + note are optional.
function RecordMaintenanceSheet({ plant, open, onClose }) {
  const create = useCreateMaintenance();
  const { success, error: toastError } = useToast();
  const [photo, setPhoto] = useState(null);
  const [note, setNote] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [dbhCm, setDbhCm] = useState('');
  const [healthStatus, setHealthStatus] = useState('');
  const id = plant.id ?? plant._id;

  function reset() {
    setPhoto(null);
    setNote('');
    setHeightCm('');
    setDbhCm('');
    setHealthStatus('');
  }

  async function submit() {
    const body = { plant: id, photo };
    if (note.trim()) body.note = note.trim();
    if (heightCm !== '') body.heightCm = Number(heightCm);
    if (dbhCm !== '') body.dbhCm = Number(dbhCm);
    if (healthStatus) body.healthStatus = healthStatus;
    try {
      await create.mutateAsync(body);
      success('Watering logged', 'Added to this tree’s maintenance history.');
      reset();
      onClose();
    } catch (err) {
      toastError("Couldn't save the log", err instanceof ApiError ? err.message : 'Try again.');
    }
  }

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) { reset(); onClose(); } }}>
      <SheetContent side="right" className="flex flex-col sm:max-w-md" style={{ fontFamily: BODY_FONT }}>
        <SheetHeader>
          <SheetTitle className="text-[#001F00]" style={{ fontFamily: HEADING_FONT }}>Record watering</SheetTitle>
          <SheetDescription className="text-[#1E1E1E]/50">
            {plant.name ?? plant.species ?? 'This tree'} — add a photo, plus any measurements.
          </SheetDescription>
        </SheetHeader>
        <div className="mt-6 flex-1 space-y-4 overflow-y-auto pr-1">
          <PhotoCapture purpose="maintenance" plantId={id} onUploaded={setPhoto} onCleared={() => setPhoto(null)} />
          <div className="space-y-1.5">
            <Label htmlFor="m-note" className="text-xs text-[#1E1E1E]/60">Note (optional)</Label>
            <Input id="m-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. soil dry, mulch refreshed" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="m-h" className="text-xs text-[#1E1E1E]/60">Height (cm)</Label>
              <Input id="m-h" type="number" min="0" step="1" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} placeholder="Optional" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-d" className="text-xs text-[#1E1E1E]/60">DBH (cm)</Label>
              <Input id="m-d" type="number" min="0" step="0.1" value={dbhCm} onChange={(e) => setDbhCm(e.target.value)} placeholder="Optional" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-[#1E1E1E]/60">Health (optional)</Label>
            <Select value={healthStatus} onValueChange={setHealthStatus}>
              <SelectTrigger><SelectValue placeholder="How does it look?" /></SelectTrigger>
              <SelectContent>
                {HEALTH_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="button" className="w-full" onClick={submit} disabled={!photo || create.isPending}>
            {create.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Submit watering log
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// Full plant detail page (replaces the cramped side drawer): big planting
// photo, location map, facts, QR, and the full weekly-maintenance gallery.
export default function PlantDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, isLoading, isError } = usePlant(id);
  const plant = data?.plant;
  const { data: maintData, isLoading: maintLoading } = useMaintenance({ plant: id, limit: 100 });
  const logs = maintData?.items ?? [];

  if (isError) {
    return (
      <div className="mt-10" style={{ fontFamily: BODY_FONT }}>
        <EmptyState
          icon={Leaf}
          title="Couldn't load this tree"
          description="It may have been removed, or check your connection."
        />
      </div>
    );
  }

  return (
    <div style={{ fontFamily: BODY_FONT }}>
      {/* Header — back + title, portaled into the desktop top bar */}
      <PageHeading>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#E2E8F0] text-[#001F00] transition-colors hover:border-[#0B5000] hover:text-[#0B5000]"
          aria-label="Back to plants"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          {isLoading ? (
            <Skeleton className="h-7 w-48" />
          ) : (
            <>
              <h1 className="truncate text-2xl font-medium text-[#001F00]" style={{ fontFamily: HEADING_FONT }}>
                {plant?.name ?? plant?.species ?? 'Tree'}
              </h1>
              <p className="truncate text-base text-[#1E1E1E]/50">
                Planted {formatDate(plant?.plantedAt)}
                {plant?.plantedBy?.name && <> by {plant.plantedBy.name}</>}
              </p>
            </>
          )}
        </div>
      </div>
      </PageHeading>

      {isLoading || !plant ? (
        <div className="mt-7 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Skeleton className="aspect-video rounded-[10px]" />
          <Skeleton className="h-64 rounded-[10px]" />
        </div>
      ) : (
        <>
          <div className="mt-7 grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
            {/* Left: photo + map */}
            <div className="space-y-6">
              <PlantPhotoEditor plant={plant} />
              {plant.geo?.lat != null && (
                <div className="space-y-2">
                  <PlantLocationMap geo={plant.geo} status={plant.status} />
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[#1E1E1E]/60">{formatGeo(plant.geo)}</span>
                    <a
                      href={`https://maps.google.com/?q=${plant.geo.lat},${plant.geo.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 font-medium text-[#0B5000] hover:underline"
                    >
                      Open in Maps <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* Right: facts + QR */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Pill value={plant.status} palette={PLANT_STATUS} />
                {plant.site?.name && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E2E8F0] px-3 py-1 text-xs text-[#1E1E1E]">
                    <MapPin className="h-3 w-3" aria-hidden /> {plant.site.name}
                  </span>
                )}
                {plant.allocation?.targetPlants && (
                  <span className="inline-flex rounded-full bg-[#0B5000]/10 px-3 py-1 text-xs font-medium text-[#0B5000]">
                    Allocation: {plant.allocation.targetPlants} target
                  </span>
                )}
              </div>

              <SpeciesEditor plant={plant} />

              <ManagePanel plant={plant} />

              <div className="grid grid-cols-2 gap-3">
                <DetailCard icon={Sprout} label="Age">{ageFromPlantedAt(plant.plantedAt)}</DetailCard>
                <DetailCard icon={Wind} label="CO₂ absorbed">{formatCo2Tonnes(plant.co2Tonnes ?? 0)}</DetailCard>
                {/* Volunteers get the donor as a bare id (no PII) — show the card only when populated or unset. */}
                {(plant.donor?.name || !plant.donor) && (
                  <DetailCard icon={User} label="Sponsor">{plant.donor?.name ?? 'Not assigned yet'}</DetailCard>
                )}
                {plant.heightCm != null && (
                  <DetailCard icon={Ruler} label="Height">{formatHeight(plant.heightCm)}</DetailCard>
                )}
                {plant.growthStage && (
                  <DetailCard icon={Leaf} label="Growth stage">
                    <span className="capitalize">{plant.growthStage}</span>
                  </DetailCard>
                )}
                {plant.dryBiomassKg != null && (
                  <DetailCard icon={Leaf} label="Dry biomass">{plant.dryBiomassKg} kg</DetailCard>
                )}
              </div>

              {plant.notes && (
                <div className="rounded-[10px] border border-[#E2E8F0] bg-[#F6FAF6] p-4 text-sm text-[#001F00]">
                  {plant.notes}
                </div>
              )}

              <QrSection
                plantId={id}
                publicCode={plant.publicCode}
                scanCount={plant.scanCount}
                lastScannedAt={plant.lastScannedAt}
              />
            </div>
          </div>

          <LatestMeasurements logs={logs} />

          {/* Maintenance gallery */}
          <section className="mt-8">
            <h2 className="text-xl font-medium text-[#001F00]" style={{ fontFamily: HEADING_FONT }}>
              Maintenance history
            </h2>
            <p className="mt-1 text-sm text-[#1E1E1E]/50">
              Every weekly watering check, with photo and the volunteer who recorded it.
            </p>
            {maintLoading ? (
              <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-72 rounded-[10px]" />
                ))}
              </div>
            ) : logs.length === 0 ? (
              <p className="mt-5 rounded-[10px] border border-dashed border-[#E2E8F0] p-10 text-center text-sm text-[#1E1E1E]/50">
                No watering logs yet for this tree.
              </p>
            ) : (
              <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {logs.map((log) => (
                  <MaintenanceCard key={log.id ?? log._id} log={log} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function MaintenanceCard({ log }) {
  return (
    <div className="overflow-hidden rounded-[10px] border border-[#E2E8F0]">
      {log.photo?.url ? (
        <img src={log.photo.url} alt="Maintenance" className="aspect-video w-full object-cover" />
      ) : (
        <div className="grid aspect-video w-full place-items-center bg-[#F6FAF6] text-[#0B5000]/30">
          <Camera className="h-8 w-8" aria-hidden />
        </div>
      )}
      <div className="space-y-1.5 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Camera className="h-4 w-4 text-[#0B5000]" aria-hidden />
          <span className="text-sm font-medium text-[#001F00]">Week of {formatDate(log.weekOf)}</span>
          <Pill value={log.healthStatus} palette={HEALTH} />
        </div>
        <div className="text-xs text-[#1E1E1E]/50">
          Logged {formatRelative(log.createdAt)}
          {log.volunteer?.name && <> by {log.volunteer.name}</>}
        </div>
        {(log.heightCm != null || log.dbhCm != null) && (
          <div className="flex flex-wrap gap-2 pt-0.5 text-xs">
            {log.heightCm != null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0B5000]/10 px-2 py-0.5 font-medium text-[#0B5000]">
                <Ruler className="h-3 w-3" aria-hidden /> {formatHeight(log.heightCm)}
              </span>
            )}
            {log.dbhCm != null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E2E8F0] px-2 py-0.5 font-medium text-[#1E1E1E]">
                ⌀ {formatDbh(log.dbhCm)}
              </span>
            )}
          </div>
        )}
        {log.note && <p className="mt-1 text-sm text-[#001F00]">{log.note}</p>}
        {log.diseaseNotes && (
          <p className="mt-1 inline-flex items-start gap-1 text-xs text-destructive">
            <Stethoscope className="mt-0.5 h-3 w-3 shrink-0" aria-hidden /> {log.diseaseNotes}
          </p>
        )}
      </div>
    </div>
  );
}

function LatestMeasurements({ logs }) {
  if (!logs || logs.length === 0) return null;
  const latest = {
    height: logs.find((l) => l.heightCm != null),
    dbh: logs.find((l) => l.dbhCm != null),
    health: logs.find((l) => l.healthStatus),
  };
  if (!latest.height && !latest.dbh && !latest.health) return null;
  return (
    <section className="mt-6 rounded-[10px] border border-[#E2E8F0] bg-[#F6FAF6] p-5">
      <div className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest text-[#0B5000]">
        <Ruler className="h-3 w-3" aria-hidden /> Latest measurements
      </div>
      <div className="grid max-w-xl grid-cols-3 gap-3">
        <MetricCell
          label="Height"
          value={latest.height ? formatHeight(latest.height.heightCm) : '—'}
          when={latest.height?.weekOf}
        />
        <MetricCell
          label="Trunk (DBH)"
          value={latest.dbh ? formatDbh(latest.dbh.dbhCm) : '—'}
          when={latest.dbh?.weekOf}
        />
        <MetricCell
          label="Health"
          value={latest.health?.healthStatus ? null : '—'}
          badge={<Pill value={latest.health?.healthStatus} palette={HEALTH} />}
          when={latest.health?.weekOf}
        />
      </div>
    </section>
  );
}

function MetricCell({ label, value, badge, when }) {
  return (
    <div className="rounded-[10px] border border-[#E2E8F0] bg-white p-3">
      <div className="text-[10px] uppercase tracking-widest text-[#1E1E1E]/50">{label}</div>
      <div className="mt-1.5 text-base font-bold text-[#001F00]">{value ?? badge}</div>
      {when && <div className="mt-1 text-[10px] text-[#1E1E1E]/45">as of {formatDate(when)}</div>}
    </div>
  );
}

function QrSection({ plantId, publicCode, scanCount, lastScannedAt }) {
  if (!plantId) return null;
  return (
    <section className="rounded-[10px] border border-[#E2E8F0] p-5">
      <div className="flex flex-col items-start gap-4 sm:flex-row">
        <div className="shrink-0 rounded-[10px] border border-[#E2E8F0] bg-white p-2">
          <AuthedImg
            src={`/api/plants/${plantId}/qr.png?size=400`}
            alt="Tree QR code"
            width={120}
            height={120}
            className="block h-28 w-28"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest text-[#0B5000]">
            <QrCode className="h-3 w-3" aria-hidden /> Tree QR
          </div>
          <p className="text-sm leading-relaxed text-[#1E1E1E]/60">
            Print it and stick it on the tree. Anyone who scans sees the planting photo, GPS, and
            weekly care — no app or login.
          </p>
          {(scanCount ?? 0) > 0 && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0B5000]/10 px-2.5 py-1 text-xs text-[#0B5000]">
              <Eye className="h-3 w-3" aria-hidden /> Viewed {scanCount}{' '}
              {scanCount === 1 ? 'time' : 'times'}
              {lastScannedAt && <> · last {formatRelative(lastScannedAt)}</>}
            </div>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <DownloadLink
              href={`/api/plants/${plantId}/qr.png?size=1024`}
              filename={`tree-${publicCode ?? plantId}.png`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#001F00] px-4 py-2 text-sm text-[#001F00] transition-colors hover:bg-[#001F00] hover:text-white"
            >
              <Download className="h-4 w-4" /> Download
            </DownloadLink>
            {publicCode && (
              <a
                href={`/tree/${publicCode}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm text-[#0B5000] hover:underline"
              >
                <ExternalLink className="h-4 w-4" /> Preview page
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
