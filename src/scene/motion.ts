type Step = { dx: number; dy: number; distance: number };
type Pose = { frame: string; flip: boolean };

/** The art faces right. A cell covers two cycles of alternating planted feet. */
export function personFrame(person: 'lev' | 'student', step: Step | null, tick: number,
                            { carrying, seated, reduced, previous }: {
                              carrying?: boolean; seated?: boolean; reduced?: boolean; previous?: Pose;
                            } = {}): Pose {
  const carry = person === 'lev' && carrying;
  if (step) {
    const direction = step.dx + step.dy > 0 ? 'front' : 'back';
    const flip = step.dx - step.dy < 0;
    const clip = carry ? 'carry' : 'walk';
    const index = reduced ? 1 : 1 + Math.floor(step.distance * 16) % 8;
    return { frame: `${person}-${clip}-${direction}-0${index}`, flip };
  }
  const second = !reduced && Math.floor(tick / 4) % 2 === 1;
  if (person === 'student') {
    if (seated) return { frame: second ? 'student-sit-front-02' : 'student-sit-front-01', flip: false };
    return { frame: person, flip: false };
  }
  const flip = previous?.flip ?? false;
  const direction = previous?.frame.includes('-back-') ? 'back' : 'front';
  if (carry) return { frame: `lev-carry-${direction}-01`, flip };
  if (!second && direction === 'front') return { frame: 'lev', flip };
  return { frame: `lev-idle-${direction}-0${second ? 2 : 1}`, flip };
}
