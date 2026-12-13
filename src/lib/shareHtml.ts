// En fristående HTML-fil med hela listan: omslag, artist, album och år, sorterad på artist.
// Fungerar för tusentals skivor. Öppnas i Safari eller förhandsvisningen i Meddelanden.
export interface HtmlItem {
  a: string;
  t: string;
  y?: number | null;
  c?: string | null; // omslagets adress, om appen redan hittat det
}

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

export function makeShareHtml(title: string, items: HtmlItem[], appUrl: string): string {
  const sorted = [...items].sort((x, y) => `${x.a} ${x.t}`.localeCompare(`${y.a} ${y.t}`, 'sv'));
  const rows = sorted
    .map((it) => {
      const img = it.c && /^https:\/\//.test(it.c) ? `<img src="${esc(it.c)}" alt="" loading="lazy">` : `<span class="ph">${esc((it.a[0] ?? '?').toUpperCase())}</span>`;
      return `<li data-s="${esc((it.a + ' ' + it.t).toLowerCase())}" data-q="${esc(it.a + ' ' + it.t)}">${img}<b>${esc(it.t)}</b><span>${esc(it.a)}${it.y ? ` · ${it.y}` : ''}</span></li>`;
    })
    .join('\n');
  const n = sorted.length;
  return `<!DOCTYPE html>
<html lang="sv"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
body{margin:0;background:#070807;color:#f3f5f3;font:15px/1.35 -apple-system,BlinkMacSystemFont,'SF Pro Text',system-ui,sans-serif}
header{padding:20px 16px 8px}h1{margin:0 0 4px;font-size:26px;color:#1db954}
.sub{color:#9aa39c;margin:0 0 12px}
input{width:100%;box-sizing:border-box;padding:12px 14px;border-radius:12px;border:1px solid #2a302b;background:#121513;color:inherit;font-size:16px}
ul{list-style:none;margin:0;padding:8px 12px 40px;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px}
li{display:grid;gap:3px}li img,.ph{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;background:#1a1e1b;display:grid;place-items:center;font-size:40px;color:#1db954}
li b{font-size:14px}li span{color:#9aa39c;font-size:13px}
footer{padding:0 16px 30px;color:#9aa39c;font-size:13px}a{color:#1db954}
</style></head><body>
<header><h1>${esc(title)}</h1><p class="sub">${n} ${n === 1 ? 'skiva' : 'skivor'}, sorterade på artist</p>
<input type="search" placeholder="Sök artist eller album" oninput="var q=this.value.toLowerCase();document.querySelectorAll('li').forEach(function(l){l.style.display=l.dataset.s.indexOf(q)<0?'none':''})"></header>
<ul>
${rows}
</ul>
<footer>Gjord med <a href="${esc(appUrl)}">MyVinylWorld</a>. Gratis, och allt sparas bara i din egen telefon.</footer>
<script>
// Omslag som saknas hämtas från iTunes när raden syns (en i taget, lugnt).
(function(){var q=[],busy=false,n=0;
function next(){if(busy||!q.length)return;busy=true;var li=q.shift(),cb='c'+(n++),s=document.createElement('script');
window[cb]=function(d){var r=d&&d.results&&d.results[0];if(r&&r.artworkUrl100){var i=new Image();i.src=r.artworkUrl100.replace(/100x100bb/,'300x300bb');i.alt='';var ph=li.querySelector('.ph');if(ph)li.replaceChild(i,ph);}delete window[cb];s.remove();setTimeout(function(){busy=false;next();},3200);};
s.onerror=function(){busy=false;};s.src='https://itunes.apple.com/search?entity=album&limit=1&term='+encodeURIComponent(li.dataset.q)+'&callback='+cb;document.head.appendChild(s);}
if(!('IntersectionObserver' in window))return;var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){io.unobserve(e.target);q.push(e.target);next();}});});
document.querySelectorAll('li').forEach(function(li){if(li.querySelector('.ph'))io.observe(li);});})();
</script>
</body></html>`;
}
