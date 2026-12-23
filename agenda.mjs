// The final agenda groups ongoing chai and concurrent family activities separately from the main programme.
// Event fields: start, end, activity, tagline, venue, audience.
export const agenda = [
  {
    date: "2026-12-26",
    label: "Saturday, 26 December",
    theme: "Arrive · Reconnect · Set the tone",
    tapri: ["13:00", "wee hours", "Rambhai’s Tapri", "The one meeting that never ends. Chai, as always. Always on. Starting now.", "Amer Lawns", "All"],
    main: [
      ["12:00", "14:00", "Welcome to Reunion 2026", "Twenty years later. Same batch. Welcome back!", "Reunion Desk", "All"],
      ["12:00", "14:00", "Check-in & Settle In", "Pick up your kit. Drop your bags. Pick up where we left off.", "Jaigarh Lawns", "All"],
      ["13:00", "16:00", "Lunch and Catch-up", "Eat first. Catch up endlessly.", "Jaigarh Lawns", "All"],
      ["16:00", "17:30", "Hi Tea", "Tea, tales and a little time-travel. T-Nite plotting begins.", "Amer Lawns", "All"],
      ["16:00", "17:30", "T-Nite Section Plotting", "Plot early. Perform brilliantly. Blame your section later.", "Jaigarh Banquet", "Alumni + spouses"],
      ["17:30", "18:30", "Get ready for the big night", "Quick change. Big night. No pressure.", "Rooms", "All"],
      ["18:30", "20:00", "Icebreakers with Tikli and Mansur", "Forgot the names? Remember the stories. You’ll be fine.", "Jaigarh Banquet + Lawns", "All"],
      ["20:00", "22:00", "Dinner and Oorja, the music band", "Dinner, live music and a few familiar surprises.", "Jaigarh Banquet", "All"],
      ["22:00", "00:00", "DJ", "The playlist is ready. The dance moves are your responsibility.", "Jaigarh Banquet", "All"],
    ],
    parallelTitle: "Meanwhile, for the kids",
    parallel: [
      ["15:00", "20:30", "Creator’s Studio", "Small hands. Big ideas. Serious fun.", "Samwaad Rooms", "Kids < 10"],
      ["15:00", "20:30", "Junior Hideaway", "Your own corner of the reunion. Go make it yours.", "Samwaad Rooms", "Kids 10+"],
    ],
  },
  {
    date: "2026-12-27",
    label: "Sunday, 27 December",
    theme: "Play · Explore · Create together",
    tapri: ["08:00", "wee hours", "Rambhai’s Tapri", "Round-the-clock chai. Because some conversations need overtime.", "Amer Lawns", "All"],
    main: [
      ["08:00", "09:00", "Women’s Breakfast", "A breakfast table for the batch’s women. Catch-ups encouraged.", "Shamiana", "Women"],
      ["08:00", "10:00", "Breakfast", "Fuel up. The day has a rather full agenda.", "Shamiana", "All"],
      ["09:30", "11:30", "Group Photos: Alums, and with Family", "Family first, batch next. Everyone in the frame, please!", "Jaigarh Lawns", "All"],
      ["11:30", "11:45", "In Memoriam", "Remembering Sachin — one of our own, always part of the Class of 2006.", "Jaigarh Banquet", "Alumni"],
      ["11:45", "12:45", "Spotlight Us", "Twenty years of stories. Here’s to the people behind them.", "Jaigarh Banquet", "Alumni"],
      ["12:45", "13:30", "Group Wars", "Bring your game face. And your section loyalty.", "Jaigarh Lawns", "Alumni"],
      ["13:30", "15:30", "Lunch", "A well-earned pause. Save some stories for the evening.", "Jaigarh Lawns", "All"],
      ["15:00", "15:30", "Watch out for a surprise!", "No hints. No spoilers. Just be there.", "Jaigarh Banquet", "Alumni"],
      ["15:45", "16:15", "WAC Run", "WAC spirit. Reunion pace. No timing the old personal bests.", "Jaigarh Lawns", "All"],
      ["16:00", "18:00", "T-Nite Practice at Rambhai’s", "A tea break before the evening gets competitive.", "Amer Lawns", "All"],
      ["18:00", "18:30", "Relax. Or not.", "Get ready to win T-Nite.", "Rooms", "All"],
      ["18:30", "19:30", "T-Nite Section Wars", "Four sections. One stage. May the best performance win.", "Jaigarh Banquet", "All"],
      ["19:30", "20:30", "POTY Awards (20 years later)", "Twenty years on. The awards are back. So are the opinions.", "Jaigarh Banquet", "All"],
      ["20:30", "22:00", "Dinner", "One more dinner with the people who made the years memorable.", "Jaigarh Banquet + Lawns", "All"],
      ["21:30", "23:30", "DJ", "Last night, last dance. No one is checking the step count.", "Jaigarh Banquet", "All"],
    ],
    parallelTitle: "Meanwhile, for spouses and kids",
    parallel: [
      ["11:30", "17:30", "Jaipur sightseeing / shopping or Jaipur Bazaar", "Pink City plans: explore, shop, snack. Repeat as required.", "Jaigarh Lawns", "Spouses"],
      ["11:30", "17:30", "Kids’ Activity Bazaar", "Their reunion, their rules. Let the fun begin.", "Jaigarh Lawns", "All kids"],
      ["11:30", "17:00", "Creator’s Studio for Kids", "Make, imagine, create. Mess is part of the brief.", "Samwaad Rooms", "Kids < 10"],
      ["11:30", "17:00", "Junior Hideaway", "Games, friends and a little independence. The lounge is yours.", "Samwaad Rooms", "Kids 10+"],
    ],
  },
  {
    date: "2026-12-28",
    label: "Monday, 28 December",
    theme: "Reflect · Recharge · Carry it forward",
    tapri: ["07:00", "11:00", "Rambhai’s Tapri", "If you’re awake, there’s chai. If there’s chai, there’s a conversation.", "Amer Lawns", "All"],
    main: [
      ["08:00", "10:00", "Breakfast and Goodbyes", "One last breakfast. No promises about the next reunion.", "Shamiana", "All"],
      ["12:00", "", "Check-out", "Take your bags. Leave the memories. See you soon-ish.", "Jaigarh Lawns", "All"],
    ],
    parallelTitle: "",
    parallel: [],
  },
];

function clock(time, showPeriod) {
  const [hour, minutes] = time.split(':');
  const period = Number(hour) < 12 ? 'am' : 'pm';
  return `<time datetime="${time}">${Number(hour) % 12 || 12}:${minutes}${showPeriod ? ' ' + period : ''}</time>`;
}

function eventTime(start, end) {
  if (end === 'wee hours') return `${clock(start, true)} till the wee hours`;
  if (!end) return clock(start, true);
  if (end === '00:00') return `${clock(start, true)}–<time datetime="00:00">midnight</time>`;
  const crossesNoon = (start < '12:00') !== (end < '12:00');
  return `${clock(start, crossesNoon)}–${clock(end, true)}`;
}

export function renderAgenda(escape, { canVolunteer = false, events = false } = {}) {
  const event = ([start, end, title, tagline, venue, audience]) => {
    const href = title === 'Spotlight Us' && (events===true||events?.spotlight) ? '/spotlight'
      : title.startsWith('POTY Awards') && (events===true||events?.poty) ? '/poty' : '';
    const name = href ? `<a href="${href}">${escape(title)}</a>` : escape(title);
    const volunteer = canVolunteer && title === 'T-Nite Section Wars'
      ? '<a class="agenda-volunteer" href="/tnite#tn-volunteer">Volunteer for T-NITE</a>'
      : '';
    return `<div class="agenda-time">${eventTime(start, end)}</div>
      <div class="agenda-event">
        <div class="agenda-event-name"><strong>${name}</strong><span class="agenda-audience">${escape(audience)}</span></div>
        <p>${escape(tagline)}</p>
        <small class="agenda-venue">${escape(venue)}</small>
        ${volunteer}
      </div>`;
  };
  const list = events => `<ol class="agenda-list" role="list">${events.map(item => `<li>${event(item)}</li>`).join('')}</ol>`;

  return `<section class="reunion-section" id="reunion-agenda"><h2>Reunion agenda</h2>
    <a class="agenda-pdf" href="/reunion/agenda.pdf" download>Download agenda (PDF)</a>
    <div class="agenda-days">
      ${agenda.map((day, index) => `<details>
        <summary>
          <span class="agenda-day-number">Day ${index + 1}</span>
          <span class="agenda-day-title"><time datetime="${day.date}">${escape(day.label)}</time>
            <span class="agenda-day-theme">${escape(day.theme)}</span>
          </span>
          <span class="agenda-chevron" aria-hidden="true"></span>
        </summary>
        <div class="agenda-day-body">
          <div class="agenda-tapri">${event(day.tapri)}</div>
          ${list(day.main)}
          ${day.parallel.length ? `<div class="agenda-parallel"><h3>${escape(day.parallelTitle)}</h3>${list(day.parallel)}</div>` : ''}
        </div>
      </details>`).join('')}
    </div>
  </section>`;
}

export const agendaCSS = `
#reunion-agenda {
  --agenda-indigo:#0e2f45;
  --agenda-terracotta:#c4573a;
  --agenda-ochre:#c98a3e;
  --agenda-olive:#4f5e3a;
  --agenda-ivory:#faf5e9;
  display:grid;
  grid-template-columns:minmax(0,1fr) auto;
  gap:.8rem 1rem;
  align-items:center;
  scroll-margin-top:85px;
  border-top-color:var(--agenda-terracotta);
}
#reunion-agenda>h2 { margin:0; }
.agenda-pdf {
  display:inline-flex;
  align-items:center;
  justify-content:center;
  min-height:44px;
  padding:.45rem .8rem;
  border:1px solid var(--line);
  border-radius:var(--r);
  background:var(--lime);
  font-weight:650;
}
.agenda-days { display:grid; gap:.7rem; grid-column:1/-1; }
.agenda-days>details {
  --agenda-day-accent:var(--agenda-indigo);
  --agenda-day-ink:var(--agenda-ivory);
  min-width:0;
  border:1px solid var(--line);
  border-radius:var(--r);
  background:var(--lime);
}
.agenda-days>details:nth-child(2) { --agenda-day-accent:var(--agenda-ochre); --agenda-day-ink:var(--agenda-indigo); }
.agenda-days>details:nth-child(3) { --agenda-day-accent:var(--agenda-olive); }
.agenda-days>details>summary {
  display:grid;
  grid-template-columns:auto minmax(0,1fr) auto;
  align-items:center;
  gap:.8rem;
  min-height:58px;
  margin:0;
  padding:.75rem 1rem;
  list-style:none;
}
.agenda-days>details>summary::-webkit-details-marker { display:none; }
.agenda-days>details>summary:hover { background:var(--tint); }
.agenda-day-number {
  align-self:start;
  padding:.32rem .5rem;
  border-radius:var(--r-sm);
  background:var(--agenda-day-accent);
  color:var(--agenda-day-ink);
  font:500 .75rem/1.2 var(--mono);
  white-space:nowrap;
}
.agenda-day-title { display:grid; gap:.2rem; }
.agenda-day-title>time { color:var(--ink); font:650 1.2rem/1.1 var(--serif); }
.agenda-day-theme { color:var(--muted); font-size:.9rem; line-height:1.25; }
.agenda-chevron {
  width:.5rem;
  height:.5rem;
  margin-right:.15rem;
  border:solid var(--brick);
  border-width:0 2px 2px 0;
  transform:rotate(45deg);
}
.agenda-days>details[open] .agenda-chevron { transform:rotate(225deg); }
.agenda-day-body { padding:0 1rem 1rem; }
.agenda-list { list-style:none; padding:0; margin:0; }
.agenda-list>li,.agenda-tapri {
  display:grid;
  grid-template-columns:minmax(8rem,10rem) minmax(0,1fr);
  gap:.45rem .9rem;
  padding:.8rem 0;
}
.agenda-list>li+li { border-top:1px solid var(--line); }
.agenda-tapri {
  border-radius:var(--r);
  margin-bottom:.4rem;
  border-inline-start:3px solid var(--agenda-ochre);
  padding:.8rem .85rem;
  background:var(--tint);
}
.agenda-time { color:var(--muted); font:500 .78rem/1.5 var(--mono); }
.agenda-time>time { color:inherit; white-space:nowrap; }
.agenda-event-name { display:flex; align-items:baseline; flex-wrap:wrap; gap:.25rem .55rem; }
.agenda-event-name>strong { font:650 1.1rem/1.15 var(--serif); }
.agenda-audience {
  display:inline-block;
  padding:.16rem .4rem;
  border:1px solid var(--line);
  border-radius:var(--r-sm);
  background:var(--paper);
  color:var(--muted);
  font:500 .72rem/1.15 var(--mono);
}
.agenda-event>p { margin:.22rem 0; }
.agenda-venue { display:block; font-size:.9rem; font-weight:650; }
.agenda-volunteer { display:inline-block; margin-top:.3rem; }
.agenda-parallel {
  margin-top:.5rem;
  padding:.8rem .85rem 0;
  border:1px solid var(--line);
  border-top:2px solid var(--agenda-olive);
  border-radius:var(--r);
  background:var(--paper);
}
.agenda-parallel>h3 { margin:0; font-size:1.12rem; }
@media (max-width:570px) {
  #reunion-agenda { grid-template-columns:minmax(0,1fr); gap:.65rem; }
  .agenda-pdf { justify-self:start; }
  .agenda-days>details>summary { gap:.6rem; padding:.7rem; }
  .agenda-day-body { padding:0 .7rem .7rem; }
  .agenda-list>li,.agenda-tapri { grid-template-columns:minmax(0,1fr); gap:.2rem; }
  .agenda-tapri,.agenda-parallel { padding-inline:.65rem; }
}
`;
