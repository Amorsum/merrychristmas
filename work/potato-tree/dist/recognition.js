const messages = {
  startup: '无法加载识别程序，请检查网络或换用新版浏览器。',
  unsupported: '浏览器缺少 AI 计算支持，请换用新版浏览器。',
  crypto: '无法校验模型，请用新版浏览器打开 HTTPS 网页。',
  network: '模型下载失败，请检查网络后重新框选。',
  integrity: '模型校验失败，请清除本站缓存后重试。',
  memory: '可用内存不足，请关闭其他页面后重试。',
  timeout: '本机识别超时，请重新框选。',
  runtime: '本机模型运行失败，请换用新版浏览器。',
  image: '图片处理失败，请尝试较小的照片。',
};

export function recognitionMessage(code) {
  return '识别暂不可用。' + (messages[code] || messages.runtime) + '也可用“保留”手绘或保留原图。';
}

// Use a disposable same-origin document for main-thread execution. Removing
// it releases the model, WASM heap and per-crop embedding together.
function pageRunner() {
  const frame = document.createElement('iframe');
  frame.hidden = true;
  frame.title = '本机图片处理';
  document.body.append(frame);
  const win = frame.contentWindow;
  const runner = {
    postMessage(data) {
      const run = () => {
        if (!frame.isConnected) return;
        if (!win.runCutout) return runner.onerror?.();
        win.runCutout(data, (message) => runner.onmessage?.({ data: message }));
      };
      if (win.runCutout) return run();
      const script = win.document.createElement('script');
      script.src = __SEGMENT_CLASSIC__;
      script.onload = run;
      script.onerror = () => runner.onerror?.();
      win.document.head.append(script);
    },
    terminate() {
      frame.remove();
    },
  };
  // An exception during WASM bootstrap can leave the factory promise pending.
  win.addEventListener('error', (event) => runner.onerror?.(event));
  win.addEventListener('unhandledrejection', (event) => runner.onerror?.(event));
  return runner;
}

const modes = [
  () => new Worker(__SEGMENT_MODULE__, { type: 'module' }),
  () => new Worker(__SEGMENT_CLASSIC__),
  pageRunner,
];

export function createRecognizer(tell) {
  let runner,
    cancel,
    mode = 0;
  function reset() {
    cancel?.();
    runner?.terminate();
    runner = null;
  }

  function attempt(input) {
    return new Promise((resolve, reject) => {
      const current = (runner ??= modes[mode]());
      let timer;
      function finish(error, masks) {
        clearTimeout(timer);
        current.onmessage = current.onerror = current.onmessageerror = null;
        cancel = null;
        if (error) reject(Error(error));
        else resolve(masks);
      }
      cancel = () => finish('cancel');
      current.onerror = (event) => {
        event?.preventDefault?.();
        finish('startup');
      };
      current.onmessageerror = () => finish('startup');
      current.onmessage = ({ data }) => {
        clearTimeout(timer);
        if (data.ready || data.progress) {
          if (data.progress) tell(data.progress);
          timer = setTimeout(() => finish('timeout'), 90000);
        } else finish(data.error, data.masks);
      };
      timer = setTimeout(() => finish('startup'), 15000);
      // Keep the original pixels until startup succeeds so retries need no new crop.
      try {
        current.postMessage(input);
      } catch {
        finish('startup');
      }
    });
  }

  async function recognize(input) {
    for (;;) {
      if (mode === 1) tell('正在使用兼容模式识别，照片仅在本机处理…');
      if (mode === 2) tell('正在本机前台识别，页面可能短暂停顿…');
      try {
        return await attempt(input);
      } catch (error) {
        if (error.message === 'cancel') throw error;
        reset();
        const code = Object.prototype.hasOwnProperty.call(messages, error.message)
          ? error.message
          : 'startup';
        // Network, integrity and resource limits do not improve by retrying
        // the same model in another execution context.
        if (mode === modes.length - 1 || !['startup', 'runtime', 'unsupported', 'crypto'].includes(code))
          throw Error(code);
        mode++;
      }
    }
  }
  return { recognize, reset };
}
