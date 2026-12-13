/**
 * Converts an ISO datetime string to local YYYY-MM-DD and HH:mm.
 */
export function isoToLocalDateAndTime(iso: string): {
  date: string;
  time: string;
} {
  const d = new Date(iso);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hours = String(d.getHours()).padStart(2, "0");
  const mins = String(d.getMinutes()).padStart(2, "0");
  return {
    date: `${year}-${month}-${day}`,
    time: `${hours}:${mins}`,
  };
}
