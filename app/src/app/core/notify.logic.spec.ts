import { decide, planStage } from './notify.logic';

const NOW = new Date('2026-12-14T06:30:00Z'); // 09:30 Istanbul

describe('plan stages', () => {
  it('moves from trend to probability to hour blocks to the morning pick', () => {
    expect(planStage('2026-12-21', NOW)).toBe('trend');
    expect(planStage('2026-12-17', NOW)).toBe('prob');
    expect(planStage('2026-12-15', NOW)).toBe('blocks');
    expect(planStage('2026-12-14', NOW)).toBe('morning');
    expect(planStage('2026-12-13', NOW)).toBeNull();
    expect(planStage('2027-01-20', NOW)).toBeNull();
  });
});

describe('deciding notifications', () => {
  const place = { id: 'p1', name: 'Kafe', state: 'sunny', params: { span: '12:00–14:30' } };
  it('notifies on a change, once per place per day', () => {
    const first = decide([place], {}, NOW);
    expect(first.notes).toEqual([{ id: 'p1', key: 'notify.sunny', params: { name: 'Kafe', span: '12:00–14:30' } }]);
    const again = decide([{ ...place, state: 'cloudy' }], first.memory, new Date('2026-12-14T10:00:00Z'));
    expect(again.notes).toEqual([]);
    const tomorrow = decide([{ ...place, state: 'cloudy' }], first.memory, new Date('2026-12-15T06:00:00Z'));
    expect(tomorrow.notes.length).toBe(1);
  });
  it('stays quiet when nothing changed', () => {
    const first = decide([place], {}, NOW);
    expect(decide([place], first.memory, new Date('2026-12-15T06:00:00Z')).notes).toEqual([]);
  });
});

describe('rain soon', () => {
  it('looks at the next two hours from now, not a fixed step of the tile', async () => {
    const { rainSoon } = await import('./notify.logic');
    const validFrom = new Date('2026-12-14T09:00:00Z');
    const live = { validFrom, stepMinutes: 15, steps: 21,
      precipRate: { sample: (_la: number, _lo: number, step: number) => (step >= 9 && step <= 14 ? 20 : 0) } } as any;
    expect(rainSoon(live, 39.9, 32.8, new Date('2026-12-14T11:00:00Z'))).toBe(true);
    expect(rainSoon(live, 39.9, 32.8, new Date('2026-12-14T09:00:00Z'))).toBe(false);
  });
});
