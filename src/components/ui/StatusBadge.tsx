import React from 'react';

const STATUS_STYLES: Record<string, string> = {
  approved: 'bg-[#E9F2ED] text-[#1F4A38] border-[#C6DDD0] dark:bg-[#182B22] dark:text-[#86C4A6] dark:border-[#284738]',
  active: 'bg-[#E9F2ED] text-[#1F4A38] border-[#C6DDD0] dark:bg-[#182B22] dark:text-[#86C4A6] dark:border-[#284738]',
  present: 'bg-[#E9F2ED] text-[#1F4A38] border-[#C6DDD0] dark:bg-[#182B22] dark:text-[#86C4A6] dark:border-[#284738]',
  valid: 'bg-[#E9F2ED] text-[#1F4A38] border-[#C6DDD0] dark:bg-[#182B22] dark:text-[#86C4A6] dark:border-[#284738]',
  confirmed: 'bg-[#E9F2ED] text-[#1F4A38] border-[#C6DDD0] dark:bg-[#182B22] dark:text-[#86C4A6] dark:border-[#284738]',
  registration_open: 'bg-[#E9F2ED] text-[#1F4A38] border-[#C6DDD0] dark:bg-[#182B22] dark:text-[#86C4A6] dark:border-[#284738]',
  promoted: 'bg-[#E9F2ED] text-[#1F4A38] border-[#C6DDD0] dark:bg-[#182B22] dark:text-[#86C4A6] dark:border-[#284738]',

  ongoing: 'bg-[#EAE6F5] text-[#4A3E73] border-[#D3CBEB] dark:bg-[#272336] dark:text-[#CFC6EE] dark:border-[#3A3452]',
  completed: 'bg-[#F3EFE9] text-[#464B46] border-[#E5E0D8] dark:bg-[#202420] dark:text-[#C4C8C2] dark:border-[#2A2F2A]',
  waitlisted: 'bg-[#EAE6F5] text-[#4A3E73] border-[#D3CBEB] dark:bg-[#272336] dark:text-[#CFC6EE] dark:border-[#3A3452]',
  waiting: 'bg-[#EAE6F5] text-[#4A3E73] border-[#D3CBEB] dark:bg-[#272336] dark:text-[#CFC6EE] dark:border-[#3A3452]',
  invited: 'bg-[#EAE6F5] text-[#4A3E73] border-[#D3CBEB] dark:bg-[#272336] dark:text-[#CFC6EE] dark:border-[#3A3452]',
  schedule_update: 'bg-[#EAE6F5] text-[#4A3E73] border-[#D3CBEB] dark:bg-[#272336] dark:text-[#CFC6EE] dark:border-[#3A3452]',

  pending: 'bg-[#F9EFE6] text-[#9A4B2C] border-[#EDD2BD] dark:bg-[#2E2019] dark:text-[#EAA082] dark:border-[#4A3226]',
  pending_approval: 'bg-[#F9EFE6] text-[#9A4B2C] border-[#EDD2BD] dark:bg-[#2E2019] dark:text-[#EAA082] dark:border-[#4A3226]',
  pending_review: 'bg-[#F9EFE6] text-[#9A4B2C] border-[#EDD2BD] dark:bg-[#2E2019] dark:text-[#EAA082] dark:border-[#4A3226]',
  changes_requested: 'bg-[#F9EFE6] text-[#9A4B2C] border-[#EDD2BD] dark:bg-[#2E2019] dark:text-[#EAA082] dark:border-[#4A3226]',
  flagged: 'bg-[#FBF0EC] text-[#B04126] border-[#F0C8BA] dark:bg-[#331C18] dark:text-[#F09A84] dark:border-[#522B24]',
  urgent: 'bg-[#FBF0EC] text-[#B04126] border-[#F0C8BA] dark:bg-[#331C18] dark:text-[#F09A84] dark:border-[#522B24]',

  rejected: 'bg-[#FBECEB] text-[#9E2A22] border-[#EFC3BF] dark:bg-[#311716] dark:text-[#E98A84] dark:border-[#4F2523]',
  suspended: 'bg-[#FBECEB] text-[#9E2A22] border-[#EFC3BF] dark:bg-[#311716] dark:text-[#E98A84] dark:border-[#4F2523]',
  revoked: 'bg-[#FBECEB] text-[#9E2A22] border-[#EFC3BF] dark:bg-[#311716] dark:text-[#E98A84] dark:border-[#4F2523]',
  absent: 'bg-[#FBECEB] text-[#9E2A22] border-[#EFC3BF] dark:bg-[#311716] dark:text-[#E98A84] dark:border-[#4F2523]',
  cancelled: 'bg-[#F3EFE9] text-[#5C615C] border-[#E5E0D8] dark:bg-[#202420] dark:text-[#A1A69F] dark:border-[#2A2F2A]',
  declined: 'bg-[#F3EFE9] text-[#5C615C] border-[#E5E0D8] dark:bg-[#202420] dark:text-[#A1A69F] dark:border-[#2A2F2A]',
  removed: 'bg-[#F3EFE9] text-[#5C615C] border-[#E5E0D8] dark:bg-[#202420] dark:text-[#A1A69F] dark:border-[#2A2F2A]',
  draft: 'bg-[#F3EFE9] text-[#5C615C] border-[#E5E0D8] dark:bg-[#202420] dark:text-[#A1A69F] dark:border-[#2A2F2A]',
  scheduled: 'bg-[#F3EFE9] text-[#5C615C] border-[#E5E0D8] dark:bg-[#202420] dark:text-[#A1A69F] dark:border-[#2A2F2A]',
  normal: 'bg-[#F3EFE9] text-[#5C615C] border-[#E5E0D8] dark:bg-[#202420] dark:text-[#A1A69F] dark:border-[#2A2F2A]',
  registration_closed: 'bg-[#F3EFE9] text-[#5C615C] border-[#E5E0D8] dark:bg-[#202420] dark:text-[#A1A69F] dark:border-[#2A2F2A]',
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const key = status.toLowerCase();
  const style =
    STATUS_STYLES[key] ||
    'bg-[#F3EFE9] text-[#5C615C] border-[#E5E0D8] dark:bg-[#202420] dark:text-[#A1A69F] dark:border-[#2A2F2A]';
  const text = label || status.replace(/_/g, ' ');

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium capitalize rounded-md border whitespace-nowrap ${style}`}
    >
      {text}
    </span>
  );
}
