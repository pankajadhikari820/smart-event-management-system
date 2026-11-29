import React, { useState } from 'react';
import { Image as ImageIcon, Plus, Trash2 } from 'lucide-react';
import { Club, ClubMember, EventRecord, GalleryItem, UserProfile } from '../../lib/types';
import { useToast } from '../../components/ToastContext';
import {
  compressImageToDataUrl,
  createGalleryItem,
  deleteGalleryItem,
} from './communityService';

interface GalleryPanelProps {
  profile: UserProfile;
  clubs: Club[];
  memberships: ClubMember[];
  events: EventRecord[];
  items: GalleryItem[];
  onRefresh: () => Promise<void>;
}

export function GalleryPanel({
  profile,
  clubs,
  memberships,
  events,
  items,
  onRefresh,
}: GalleryPanelProps) {
  const { showToast } = useToast();
  const [clubId, setClubId] = useState('');
  const [eventId, setEventId] = useState('');
  const [caption, setCaption] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [busy, setBusy] = useState(false);

  const isFacultyOrAdmin =
    profile.role === 'college_admin' || profile.role === 'faculty_coordinator';

  const eligibleClubs = clubs.filter((c) => {
    if (c.status !== 'active') return false;
    if (isFacultyOrAdmin || c.leadUid === profile.uid) return true;
    return memberships.some(
      (m) => m.clubId === c.clubId && m.uid === profile.uid && m.status === 'active'
    );
  });

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      setImageUrl(compressed);
      showToast('Photo compressed for zero-cost storage.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to process image.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const club = eligibleClubs.find((c) => c.clubId === clubId) || eligibleClubs[0];
    if (!club) {
      showToast('Join an active club first to upload gallery photos.', 'error');
      return;
    }
    const event = events.find((ev) => ev.eventId === eventId) || null;
    setBusy(true);
    try {
      await createGalleryItem({
        profile,
        club,
        event,
        caption,
        imageUrl,
      });
      setCaption('');
      setImageUrl('');
      setEventId('');
      showToast('Photo added to campus gallery.', 'success');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to post photo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (item: GalleryItem) => {
    setBusy(true);
    try {
      await deleteGalleryItem(item.itemId);
      showToast('Gallery item removed.', 'info');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="cems-card p-6 space-y-2">
        <div className="flex items-center gap-2">
          <ImageIcon className="w-4 h-4 text-[#1F4A38] dark:text-[#3E8B6B]" />
          <h2 className="text-base font-semibold">Campus Event Gallery (Zero Storage Cost)</h2>
        </div>
        <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
          Photos are compressed directly in your browser using HTML5 Canvas or linked via HTTPS
          with no Firebase Storage bucket required.
        </p>
      </div>

      {eligibleClubs.length > 0 && (
        <form onSubmit={(e) => void handleCreate(e)} className="cems-card p-6 space-y-4">
          <h3 className="text-sm font-semibold">Post Campus Photo</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Club</label>
              <select
                required
                value={clubId || eligibleClubs[0]?.clubId || ''}
                onChange={(e) => setClubId(e.target.value)}
                className="cems-input text-xs"
              >
                {eligibleClubs.map((c) => (
                  <option key={c.clubId} value={c.clubId}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Related Event (Optional)</label>
              <select
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                className="cems-input text-xs"
              >
                <option value="">General Club Moment</option>
                {events.map((ev) => (
                  <option key={ev.eventId} value={ev.eventId}>
                    {ev.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Choose Image File</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleFileChange(e.target.files?.[0])}
                className="text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Or HTTPS Image URL</label>
              <input
                type="url"
                value={imageUrl.startsWith('data:') ? '' : imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://..."
                className="cems-input text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Caption</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={300}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Hackathon closing ceremony..."
              className="cems-input text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !imageUrl}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[40px] disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{busy ? 'Posting...' : 'Publish Photo'}</span>
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.length === 0 ? (
          <div className="cems-card p-6 col-span-full text-xs text-[#5C615C] dark:text-[#A1A69F]">
            No gallery photos uploaded for this college yet.
          </div>
        ) : (
          items.map((item) => {
            const canDelete = item.authorUid === profile.uid || isFacultyOrAdmin;
            return (
              <article
                key={item.itemId}
                className="cems-card overflow-hidden flex flex-col justify-between"
              >
                <div className="aspect-video bg-[#F3EFE9] dark:bg-[#202420] overflow-hidden">
                  <img
                    src={item.imageUrl}
                    alt={item.caption}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 space-y-2">
                  <p className="text-xs font-medium">{item.caption}</p>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#5C615C] dark:text-[#A1A69F]">
                    <span className="truncate">
                      {item.clubName}
                      {item.eventTitle ? ` · ${item.eventTitle}` : ''}
                    </span>
                    {canDelete && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(item)}
                        aria-label="Delete photo"
                        className="text-[#DC2626] hover:opacity-80 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
