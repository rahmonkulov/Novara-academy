'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowRight} from 'lucide-react';
import {majors} from '../data';
import {useQuestionnaireTool} from '../fit/browser-tool';
import {useProfileSummary} from '../site-chrome';
import {SoftLink} from '../soft-link';

const MOST = 3;

// The first question of the questionnaire, asked right here. The answer goes with the student to /fit.
export function StartBand() {
  const [picked, setPicked] = useState<string[]>([]);
  const summary = useProfileSummary();
  const router = useRouter();
  useQuestionnaireTool(() => router.push('/fit'));
  const toggle = (major: string) => setPicked(now => (now.includes(major) ? now.filter(item => item !== major) : [...now, major].slice(-MOST)));
  return (
    <section className="band" aria-labelledby="band-title">
      <div className="wrap">
        <div>
          <h2 id="band-title">Not sure where to start?</h2>
          <p>Tell us once what you like, what you score and what your family can pay. You get a list that fits, with reasons. It takes about 10 minutes, and your answers stay on this device until you ask for the AI report.</p>
          <SoftLink className="band-see" href="/fit?sample=1">See an example first</SoftLink>
        </div>
        <div>
          <h3 id="band-question">What do you want to study?</h3>
          <div className="band-majors" role="group" aria-labelledby="band-question">
            {majors.map(major => <button key={major} type="button" aria-pressed={picked.includes(major)} onClick={() => toggle(major)}>{major}</button>)}
          </div>
          <SoftLink className="band-go" href={picked.length && !summary ? `/fit?${new URLSearchParams({majors: picked.join('|')})}` : '/fit'}>
            {summary ? 'Continue my profile' : 'Find my fit'} <ArrowRight size={20} />
          </SoftLink>
        </div>
      </div>
    </section>
  );
}
