// Time formatting with an explicit time zone, for example "6 Dec, 06:40 CET".

const formatters = new Map();

function formatterFor(timeZone) {
  if (!formatters.has(timeZone)) {
    formatters.set(timeZone, new Intl.DateTimeFormat('en-GB', {
      timeZone,
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZoneName: 'short',
    }));
  }
  return formatters.get(timeZone);
}

// unixSeconds -> "6 Dec, 06:40 CET" in the given IANA time zone.
export function formatTime(unixSeconds, timeZone) {
  const parts = Object.fromEntries(
    formatterFor(timeZone).formatToParts(new Date(unixSeconds * 1000)).map((p) => [p.type, p.value]),
  );
  return `${parts.day} ${parts.month}, ${parts.hour}:${parts.minute} ${parts.timeZoneName}`;
}

// The visitor's own time zone, or UTC if the browser does not say.
export function visitorTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}
