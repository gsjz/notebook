import UiIcon from './UiIcon';

export default function ExperimentalFeatures() {
  return (
    <section className="experimental-page" aria-label="实验性功能">
      <div className="experimental-empty">
        <UiIcon name="flask" size={36} />
        <h1>实验室</h1>
        <p>目前没有开放试用的功能。</p>
      </div>
    </section>
  );
}
