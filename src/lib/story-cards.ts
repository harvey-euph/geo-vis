// shortcut: placeholder copy from the selected place, replace storiesForSubject when cards come from another source.

export interface StoryCard {
  id: string;
  title: string;
  body: string;
}

export interface StorySubject {
  id: string;
  name: string;
  level: "ADM0" | "ADM1" | "ADM2" | "group" | "unknown";
  parentName: string;
  code: string;
  members: string;
  adm1Count?: number;
  adm2Count?: number;
}

const LEVEL_LABEL: Record<StorySubject["level"], string> = {
  ADM0: "國家",
  ADM1: "一級行政區",
  ADM2: "二級行政區",
  group: "群組",
  unknown: "區域",
};

export function storiesForSubject(subject: StorySubject): StoryCard[] {
  const level = LEVEL_LABEL[subject.level];

  if (subject.level === "group") {
    return [
      {
        id: `${subject.id}:who`,
        title: subject.name,
        body: subject.members
          ? `${subject.name} 把這些區域放在一起：${subject.members}。`
          : `${subject.name} 是一個合併群組。`,
      },
      {
        id: `${subject.id}:code`,
        title: "涵蓋範圍",
        body: subject.code
          ? `這組對到的代碼是 ${subject.code}。`
          : "這組還沒對到國家代碼。",
      },
    ];
  }

  if (subject.level === "unknown") {
    return [
      {
        id: `${subject.id}:who`,
        title: "已選取的區域",
        body: `目前只知道識別碼 ${subject.id}，名稱還沒對上地圖資料。`,
      },
    ];
  }

  const place = subject.code ? `${subject.name}（${subject.code}）` : subject.name;
  const cards: StoryCard[] = [
    {
      id: `${subject.id}:who`,
      title: subject.name,
      body:
        subject.level === "ADM0"
          ? `${place} 是這張地圖上的一個國家。`
          : subject.parentName
            ? `${subject.name} 是 ${subject.parentName}（${subject.code}）的${level}。`
            : `${place} 是一個${level}。`,
    },
  ];

  if (
    subject.level === "ADM0" &&
    subject.adm1Count != null &&
    subject.adm2Count != null
  ) {
    cards.push({
      id: `${subject.id}:admin`,
      title: "行政區劃",
      body: `資料裡有 ${subject.adm1Count} 個一級行政區，以及 ${subject.adm2Count} 個二級行政區。`,
    });
  }

  return cards;
}
