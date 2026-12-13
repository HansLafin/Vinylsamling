'use client';
// iTunes och Deezer svarar webbläsare via JSONP (en skript-tagg med en callback).
let jsonpN = 0;
export function jsonp(url: string, param = 'callback'): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const name = `__mvwItunes${++jsonpN}`;
    const s = document.createElement('script');
    const w = window as unknown as Record<string, unknown>;
    const done = () => {
      clearTimeout(timer);
      delete w[name];
      s.remove();
    };
    const timer = setTimeout(() => {
      done();
      reject(new Error('tjänsten svarade inte'));
    }, 15000);
    w[name] = (d: unknown) => {
      done();
      resolve(d);
    };
    s.onerror = () => {
      done();
      reject(new Error('tjänsten svarade inte'));
    };
    s.src = `${url}&${param}=${name}`;
    document.head.appendChild(s);
  });
}
