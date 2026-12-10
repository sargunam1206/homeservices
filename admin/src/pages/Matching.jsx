import SettingsForm from '../components/SettingsForm';

export default function Matching() {
  return (
    <SettingsForm
      group="matching" module="matching" title="Matching and assignment rules"
      note="Controls how new booking requests are matched to professionals. Admins can always assign or reassign manually from Bookings."
      fields={[
        { name: 'matchSkill', label: 'Match by skill', type: 'toggle', hint: "Professional's skills must include the service category" },
        { name: 'matchLocation', label: 'Match by location', type: 'toggle', hint: 'Professional must be in the booking city' },
        { name: 'matchAvailability', label: 'Match by availability', type: 'toggle', hint: 'Only professionals marked available' },
        { name: 'autoAssign', label: 'Auto-assign', type: 'toggle', hint: 'Assign the best match automatically' },
        { name: 'manualFallback', label: 'Manual fallback', type: 'toggle', hint: 'Send to admin when nobody accepts in time' },
        { name: 'requestTimeoutMins', label: 'Request timeout (minutes)', type: 'number', hint: 'Time a professional has to accept' },
        { name: 'maxProfessionalsPerRequest', label: 'Professionals notified per request', type: 'number' },
        { name: 'noResponseAlertHours', label: 'Enquiry no-response alert (hours)', type: 'number', hint: 'Flag enquiries with no quotes after this long' },
      ]}
    />
  );
}
