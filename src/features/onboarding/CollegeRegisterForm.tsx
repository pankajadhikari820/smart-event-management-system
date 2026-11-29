import React, { useState } from 'react';
import { CollegeType } from '../../lib/types';

interface CollegeRegisterFormProps {
  defaultEmail: string;
  fullName: string;
  onChangeFullName: (val: string) => void;
  submitting: boolean;
  onSubmit: (payload: {
    collegeName: string;
    collegeType: CollegeType;
    officialEmail: string;
    contactNumber: string;
    address: string;
    website: string;
  }) => Promise<void>;
}

export function CollegeRegisterForm({
  defaultEmail,
  fullName,
  onChangeFullName,
  submitting,
  onSubmit,
}: CollegeRegisterFormProps) {
  const [collegeName, setCollegeName] = useState('');
  const [collegeType, setCollegeType] = useState<CollegeType>('University');
  const [officialEmail, setOfficialEmail] = useState(defaultEmail);
  const [contactNumber, setContactNumber] = useState('');
  const [address, setAddress] = useState('');
  const [website, setWebsite] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit({
      collegeName,
      collegeType,
      officialEmail,
      contactNumber,
      address,
      website,
    });
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="cems-card p-6 space-y-4">
      <div className="space-y-1">
        <h2 className="text-base font-semibold">Submit New College for Approval</h2>
        <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
          New colleges start in Pending status until reviewed by a Platform Admin.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium mb-1">College / University Name</label>
          <input
            type="text"
            required
            value={collegeName}
            onChange={(e) => setCollegeName(e.target.value)}
            placeholder="Graphic Era Hill University"
            className="cems-input"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Institution Type</label>
          <select
            value={collegeType}
            onChange={(e) => setCollegeType(e.target.value as CollegeType)}
            className="cems-input"
          >
            <option value="University">University</option>
            <option value="College">College</option>
            <option value="Institute">Institute</option>
            <option value="School">School</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Your Full Name (College Admin)</label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => onChangeFullName(e.target.value)}
            className="cems-input"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Official College Email</label>
          <input
            type="email"
            required
            value={officialEmail}
            onChange={(e) => setOfficialEmail(e.target.value)}
            className="cems-input"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Contact Number</label>
          <input
            type="text"
            required
            minLength={5}
            value={contactNumber}
            onChange={(e) => setContactNumber(e.target.value)}
            placeholder="+91 9876543210"
            className="cems-input"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium mb-1">Campus Address</label>
          <input
            type="text"
            required
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Haldwani, Uttarakhand"
            className="cems-input"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium mb-1">Website (Optional)</label>
          <input
            type="url"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="https://college.edu"
            className="cems-input"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full px-4 py-2.5 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] dark:hover:bg-[#4CA37E] text-white text-sm font-medium min-h-[44px]"
      >
        {submitting ? 'Submitting...' : 'Submit College Application'}
      </button>
    </form>
  );
}
