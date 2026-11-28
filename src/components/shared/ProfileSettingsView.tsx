import React, { useState } from 'react';
import { Bell, KeyRound, LogOut, Moon, Save, Shield, Sun } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { NotificationPrefs } from '../../types';
import { Button } from '../ui/Button';

export function ProfileSettingsView() {
  const { firebaseUser, profile, institution, clubMemberships, updateOwnProfile, changePassword, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [studentId, setStudentId] = useState(profile?.studentId || '');
  const [department, setDepartment] = useState(profile?.department || '');
  const [course, setCourse] = useState(profile?.course || '');
  const [year, setYear] = useState(profile?.year || '');
  const [prefs, setPrefs] = useState<NotificationPrefs>(
    profile?.notificationPrefs || {
      eventAnnouncements: true,
      attendanceAlerts: true,
      certificateAlerts: true,
      clubInvitations: true,
    }
  );

  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [updatingPw, setUpdatingPw] = useState(false);

  if (!profile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      showToast('Validation error', 'error', 'Full name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      await updateOwnProfile({
        fullName,
        studentId,
        department,
        course,
        year,
        notificationPrefs: prefs,
      });
      showToast('Profile saved', 'success', 'Your institutional profile and preferences were updated.');
    } catch (err) {
      showToast('Update failed', 'error', err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast('Password too short', 'error', 'Password must be at least 6 characters.');
      return;
    }
    setUpdatingPw(true);
    try {
      await changePassword(newPassword);
      setNewPassword('');
      showToast('Password updated', 'success', 'Your login password has been updated.');
    } catch (err) {
      showToast(
        'Re-authentication may be required',
        'warning',
        err instanceof Error ? err.message : 'Sign out and back in if using Google or stale session.'
      );
    } finally {
      setUpdatingPw(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="cems-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
          <div>
            <h2 className="text-lg font-bold font-display text-[#1C1E1C] dark:text-[#F2EFE9]">
              Institutional Profile
            </h2>
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] mt-0.5">
              Bound to <strong className="text-[#1C1E1C] dark:text-[#F2EFE9]">{institution?.name || profile.institutionName}</strong>
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#C6DDD0] dark:border-[#284738] bg-[#E9F2ED] dark:bg-[#182B22] text-[#1F4A38] dark:text-[#86C4A6]">
            <Shield className="w-3.5 h-3.5" />
            {profile.role}
          </span>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="cems-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email Address</label>
              <input
                type="email"
                disabled
                value={profile.email || firebaseUser?.email || ''}
                className="cems-input bg-[#F3EFE9] dark:bg-[#202420] opacity-75"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Student ID / Employee Code</label>
              <input
                type="text"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="GEU-2026-042"
                className="cems-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Computer Science"
                className="cems-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Course / Program</label>
              <input
                type="text"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                placeholder="B.Tech"
                className="cems-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Academic Year</label>
              <input
                type="text"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="3rd Year"
                className="cems-input"
              />
            </div>
          </div>

          <div className="pt-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5C615C] dark:text-[#A1A69F] flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5" />
              Notification Preferences
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {[
                { key: 'eventAnnouncements' as const, label: 'Club announcements & schedule alerts' },
                { key: 'attendanceAlerts' as const, label: 'QR scan & attendance review updates' },
                { key: 'certificateAlerts' as const, label: 'Certificate issuance & reissues' },
                { key: 'clubInvitations' as const, label: 'Club role invitations & updates' },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] bg-[#FAF8F5] dark:bg-[#111311] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={prefs[item.key]}
                    onChange={(e) => setPrefs((p) => ({ ...p, [item.key]: e.target.checked }))}
                    className="accent-[#1F4A38] w-4 h-4"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <Button type="submit" loading={saving} icon={<Save className="w-4 h-4" />}>
            Save Profile &amp; Preferences
          </Button>
        </form>
      </div>

      {clubMemberships.length > 0 && (
        <div className="cems-card p-6 space-y-3">
          <h3 className="text-base font-bold font-display">Active Club Memberships</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {clubMemberships.map((m) => (
              <div key={m.id} className="p-3 rounded-xl border border-[#E5E0D8] dark:border-[#2A2F2A] bg-[#FAF8F5] dark:bg-[#111311]">
                <p className="text-sm font-semibold">{m.clubName || m.clubId}</p>
                <p className="text-xs text-[#1F4A38] dark:text-[#86C4A6] font-medium mt-0.5">
                  Position: {m.position}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Password & Theme */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="cems-card p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold font-display">Appearance</h3>
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] mt-0.5">
              Persisted across sessions in your browser.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                theme === 'light'
                  ? 'border-[#1F4A38] bg-[#E9F2ED] text-[#1F4A38]'
                  : 'border-[#E5E0D8] dark:border-[#2A2F2A]'
              }`}
            >
              <Sun className="w-4 h-4" />
              Light Ivory
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                theme === 'dark'
                  ? 'border-[#3E8B6B] bg-[#182B22] text-[#86C4A6]'
                  : 'border-[#E5E0D8] dark:border-[#2A2F2A]'
              }`}
            >
              <Moon className="w-4 h-4" />
              Dark Obsidian
            </button>
          </div>
        </div>

        <form onSubmit={handlePasswordChange} className="cems-card p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold font-display">Update Password</h3>
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] mt-0.5">
              For email-based institution or student accounts.
            </p>
          </div>
          <input
            type="password"
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (min 6 characters)"
            className="cems-input"
          />
          <div className="flex items-center justify-between gap-2">
            <Button type="submit" size="sm" loading={updatingPw} icon={<KeyRound className="w-3.5 h-3.5" />}>
              Change Password
            </Button>
            <Button type="button" size="sm" variant="outline" icon={<LogOut className="w-3.5 h-3.5" />} onClick={logout}>
              Logout
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
