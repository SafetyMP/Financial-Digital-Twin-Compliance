import { useState } from 'react';
import { platforms, type Topic } from '../lib/platform';
import { REPOSITORY_URL } from '../lib/site';
import styles from './FundingDesk.module.css';

const groups: Record<string, Record<string, Topic>> = platforms;
const areas = Object.keys(groups);

function References({ label, links }: { label: string; links: Record<string, string> }) {
  return <div>
    <h3>{label}</h3>
    <div className={styles.references}>
      {Object.entries(links).map(([name, path]) =>
        <a key={path} href={REPOSITORY_URL + '/blob/main/' + path} target="_blank" rel="noopener noreferrer">{name} ↗</a>)}
    </div>
  </div>;
}

export function PlatformExplorer() {
  const [area, setArea] = useState(areas[0]);
  const [module, setModule] = useState('payments');
  const [index, setIndex] = useState(0);
  const topic = groups[area][module];
  const browser = topic.mode === 'Browser';
  const choices = browser ? topic.choices : topic.examples.map(([name]) => name);
  const [result, explanation] = browser ? topic.run(index) : topic.examples[index].slice(1);
  return <section aria-label="Platform explorer" className={styles.explorer}>
    <div className={styles.topics} role="group" aria-label="Engineering area">
      {areas.map(name => <button key={name} aria-pressed={area === name} onClick={() => {
        setArea(name); setModule(Object.keys(groups[name])[0]); setIndex(0);
      }}>{name}</button>)}
    </div>
    <div className={styles.developer}>
      <div>
        <label className={styles.pick}>Explore a feature
          <select value={module} onChange={event => { setModule(event.target.value); setIndex(0); }}>
            {Object.entries(groups[area]).map(([key, feature]) => <option key={key} value={key}>{feature.title}</option>)}
          </select>
        </label>
        <p>{topic.description}</p>
        <div className={styles.actions} role="group" aria-label="Compare examples">
          {choices.map((choice,i) => <button key={choice} aria-pressed={i === index} onClick={() => setIndex(i)}>{choice}</button>)}
        </div>
        <div className={styles.record} role="status">
          <p className={styles.kicker}>{browser ? 'Computed here · synthetic data' : topic.mode + ' · expected only'}</p>
          <b>{result}</b>
          <p>{explanation}</p>
        </div>
      </div>
      <div className={styles.sources}>
        <h2>Inspect the implementation</h2>
        <p>{browser ? 'The controls run the TypeScript model in this page. Compare its output with the test cases.' : 'Compare the selected example with its source and test. This page starts no services and runs no external tests.'}</p>
        <References label="Source" links={topic.sources}/>
        <References label="Verification" links={topic.checks}/>
      </div>
    </div>
  </section>;
}
