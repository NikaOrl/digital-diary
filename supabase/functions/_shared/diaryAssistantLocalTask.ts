// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- The Edge build accepts this import, the app typechecker does not.
// @ts-ignore: Deno requires the extension; the app's bundler also resolves it.
import * as actions from './diaryAssistantAction.ts';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- The Edge build accepts this import, the app typechecker does not.
// @ts-ignore: Deno requires the extension; the app's bundler also resolves it.
import * as dates from './diaryAssistantDate.ts';

const { parseSpokenCount, parseSpokenInterval, taskDateStart } = dates;

const command =
  /^(?:пожалуйста[, ]+)?(?:(?:в список\s+(.+?)\s+))?(добавь|создай|запиши|заведи)(?=$|[\s:,.!«“"])[\s:,.!]*/iu;
const taskLabel = /^(?:новое\s+)?(?:дело|задачу)(?=$|[\s:,.!«“"])[\s:,.!]*/iu;
const kindLabel =
  /^(по таймеру|таймерное|повторяющееся|обычное)(?=$|[\s:,.!«“"])[\s:,.!]*/iu;
const quotedText = /«[^»]*»|“[^”]*”|„[^“]*“|"[^"]*"/gu;
const leadingList = new RegExp(
  String.raw`^в список\s+(${quotedText.source})[\s,:]+`,
  'iu',
);
const descriptionLabel =
  /(?:^|[\s,;])(?:в описании\s+(?:оставь|укажи|напиши)|описание)(?=$|[\s:«“"])[\s:]*/giu;

// A deliberately small set of explicit labels, not a local natural-language assistant.
const fields = [
  ['description', descriptionLabel],
  ['listName', /(?:^|[\s,;])в список(?=$|[\s:«“"])[\s:]*/giu],
  [
    'assigneeName',
    /(?:^|[\s,;])(?:исполнитель|назначь)(?=$|[\s:«“"])[\s:]*/giu,
  ],
  ['unassigned', /(?:^|[\s,;])без исполнителя(?=$|[\s,;.!])/giu],
  [
    'startsOn',
    /(?:^|[\s,;])(?:пусть будет\s+)?(?:доступно|актуально|начало)\s+с(?=$|[\s:])[\s:]*/giu,
  ],
  [
    'startsOn',
    new RegExp(String.raw`[,;]\s*(?=с\s)|\s+(?=с\s+${taskDateStart})`, 'giu'),
  ],
  [
    'deadline',
    new RegExp(
      String.raw`(?:^|[\s,;])дедлайн(?=$|[\s:,])[\s:]*|[,;]\s*(?=до\s)|\s+(?=до\s+${taskDateStart})`,
      'giu',
    ),
  ],
  [
    'focusMinutes',
    /(?:[,;]\s*|\s+)(?:на\s+)?(?=(?:\d+|ноль|одну|одна|две|три|четыре|пять|шесть|семь|восемь|девять|десять)\s+минут(?:а|ы|у)?(?=$|[\s,;.!]))/giu,
  ],
  [
    'date',
    new RegExp(
      String.raw`(?:^|[\s,;])на\s+(?=${taskDateStart})|[,;]\s*на(?=$|[\s:])[\s:]*|[,;\s]\s*(?=через\s)`,
      'giu',
    ),
  ],
  ['recurrence', /(?:^|[\s,;])повтор(?:ять|яй)\s+через(?=$|[\s:])[\s:]*/giu],
  ['calendarRecurrence', /(?:^|[\s,;])кажд(?:ый|ую|ое|ые)(?=\s)/giu],
] as const;

function clarify(text: string): actions.AssistantReply {
  return { text, actions: [] };
}

function maskQuotes(text: string) {
  return text.replace(quotedText, (value) => '~'.repeat(value.length));
}

function clean(text: string) {
  const trimmed = text.replace(/^[\s,:;]+|[\s,;.!?]+$/gu, '');
  const quoted = trimmed.match(quotedText)?.[0];
  return quoted === trimmed ? trimmed.slice(1, -1).trim() : trimmed;
}

function capitalized(text: string) {
  return text.slice(0, 1).toUpperCase() + text.slice(1);
}

function lastCorrection(text: string) {
  const corrections = [
    ...maskQuotes(text).matchAll(
      /(?:[,;.…—]\s*нет(?=[\s,:;—])|\sнет(?=[,:;—]))[\s,:;—]*/giu,
    ),
  ];
  const last = corrections.at(-1);
  return last ? text.slice(last.index + last[0].length) : text;
}

export function parseLocalTaskDraft(
  message: string,
  today: string,
): actions.AssistantReply | undefined {
  const text = message
    .trim()
    .replace(/^эй[\s,!:]+/iu, '')
    .replace(/\s+/gu, ' ');
  const prefix = command.exec(text);
  if (!prefix) return;
  let body = text.slice(prefix[0].length);
  const list = leadingList.exec(body);
  if (list) body = body.slice(list[0].length);
  const listName = prefix[1] ?? list?.[1];
  const explicitTask = taskLabel.test(body);
  body = body.replace(taskLabel, '');
  const kind = kindLabel.exec(body)?.[1]?.toLowerCase();
  body = body.replace(kindLabel, '').replace(taskLabel, '');
  const masked = maskQuotes(body);
  const descriptionAt = masked.search(descriptionLabel);
  const commandText =
    descriptionAt < 0 ? masked : masked.slice(0, descriptionAt);
  if (
    /(?:^|[\s,;])(?:в план|в сегодняшний день|в сегодняшний план|в сегодняшние дела|в главные дела)(?=$|[\s.!?])/iu.test(
      commandText,
    )
  )
    return;
  // Leave ambiguous additions to the assistant (groceries, focus, calendar, etc.).
  if (
    !explicitTask &&
    !kind &&
    !listName &&
    ((prefix[2].toLowerCase() === 'добавь' &&
      /(?:^|\s)на сегодня(?=$|[\s,;.!?])/iu.test(commandText)) ||
      (!/^~+/u.test(commandText) &&
        lastCorrection(commandText) === commandText))
  )
    return;

  const matches = fields
    .flatMap(([field, pattern]) =>
      [...masked.matchAll(pattern)].map((match) => ({
        field,
        from: match.index,
        to: match.index + match[0].length,
      })),
    )
    .sort((a, b) => a.from - b.from || b.to - a.to);
  const markers: typeof matches = [];
  for (const marker of matches) {
    const previous = markers.at(-1);
    if (previous && marker.from < previous.to) continue;
    if (
      marker.field === 'date' &&
      previous &&
      ['startsOn', 'deadline', 'date', 'recurrence'].includes(previous.field) &&
      !masked.slice(previous.to, marker.from).trim() &&
      /^через\s/iu.test(masked.slice(marker.to))
    )
      continue;
    // Inside a description, unquoted text stays literal until a labeled clause separator.
    if (previous?.field === 'description') {
      const description = masked.slice(previous.to, marker.from).trim();
      if (
        !/^~+$/u.test(description) &&
        !/[,;]/u.test(masked.slice(marker.from - 1, marker.from + 1))
      )
        continue;
    }
    markers.push(marker);
  }
  const rawTitle = lastCorrection(body.slice(0, markers[0]?.from));
  if (
    !explicitTask &&
    !kind &&
    !listName &&
    /^купить\s/iu.test(maskQuotes(rawTitle))
  )
    return;
  const title = capitalized(clean(rawTitle));
  const raw: Record<string, unknown> = {
    kind:
      kind === 'по таймеру' || kind === 'таймерное'
        ? 'timer'
        : kind === 'повторяющееся'
          ? 'recurring'
          : 'manual',
    title,
    ...(listName && { listName: clean(listName) }),
  };
  for (const [index, marker] of markers.entries()) {
    const value = clean(body.slice(marker.to, markers[index + 1]?.from));
    switch (marker.field) {
      case 'description':
        raw.description = capitalized(value);
        break;
      case 'unassigned':
        raw.assigneeName = 'Без исполнителя';
        break;
      case 'calendarRecurrence':
        return clarify(
          'Укажи интервал после выполнения, например «повторять через две недели после выполнения».',
        );
      case 'recurrence': {
        const interval = parseSpokenInterval(
          value.replace(/ после выполнения$/iu, ''),
        );
        if (!interval)
          return clarify(
            'Укажи интервал после выполнения, например «через две недели после выполнения».',
          );
        if (!kind && raw.kind === 'manual') raw.kind = 'recurring';
        raw.recurrenceCount = interval.count;
        raw.recurrenceUnit = interval.unit;
        break;
      }
      case 'focusMinutes': {
        const duration = /^(\S+) минут(?:а|ы|у)?(?: за подход)?$/iu.exec(value);
        if (!kind && raw.kind === 'manual') raw.kind = 'timer';
        raw.focusMinutes = duration ? parseSpokenCount(duration[1]) : NaN;
        break;
      }
      default:
        raw[marker.field] = value;
    }
  }
  const { action, clarification } = actions.parseAssistantTaskDraft(raw, today);
  return action
    ? { text: 'Проверь черновик нового дела.', actions: [action], action }
    : clarify(clarification);
}
