import { OrgChart } from '@/components/organization/org-chart';

// Jobs critique §2.1 (P1): removed the separate page header — OrgToolbar is the
// single command bar, with the serif title injected on its left side. Saves ~56px
// of vertical real estate and one visual jump.
export default function OrganizationPage() {
  return (
    <div className="flex h-full flex-col">
      <OrgChart />
    </div>
  );
}
