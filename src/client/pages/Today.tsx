function greeting(hour: number) {
  if (hour < 10) return 'God morgen';
  if (hour < 17) return 'God dag';
  return 'God kveld';
}

export function TodayPage() {
  return (
    <section>
      <h1 className="text-3xl font-bold">{greeting(new Date().getHours())}</h1>
      <p className="mt-2 text-subtle">Ingen oppgaver ennå. Planter og oppgaver kommer i neste steg (import av v1-data).</p>
    </section>
  );
}
