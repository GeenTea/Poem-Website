/**
 * Демо-данные для показа сайта (прод или локально): 12 авторов, стихи, лайки,
 * комментарии с ответами, лайки комментариев и подписки. Контент на английском.
 *
 * Запуск: pnpm seed:demo   (берёт DATABASE_URL из окружения или .env)
 *
 * Безопасно для настоящих пользователей: трогает только демо-аккаунты (@example.com).
 * Повторный запуск пересоздаёт стихи демо-авторов (вместе с их лайками и комментариями).
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import { PrismaClient, type User } from 'generated/prisma/client';
import { tags } from './seed-tags';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const DEMO_PASSWORD = 'demo12345';
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);
// Не позже текущего момента — у свежих стихов комментарии не должны оказаться «в будущем»
const notInFuture = (date: Date) => new Date(Math.min(date.getTime(), Date.now()));

// Предсказуемый генератор случайных чисел: при каждом запуске одинаковые лайки и комментарии
function createRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = createRandom(2026);
const randomInt = (min: number, maxExclusive: number) => min + Math.floor(random() * (maxExclusive - min));
const pick = <T>(list: T[]) => list[randomInt(0, list.length)];
const shuffle = <T>(list: T[]) => [...list].sort(() => random() - 0.5);

// ---------- Авторы ----------

const users = [
  { username: 'demo', displayName: 'Demo Reader', bio: 'A guest account for exploring Poem Nest. Feel free to look around.' },
  { username: 'clara.wren', displayName: 'Clara Wren', bio: 'Kitchen tables, old houses, and the people who used to live in them.' },
  { username: 'jonah_reyes', displayName: 'Jonah Reyes', bio: 'Night shifts, highways and the radio between stations.' },
  { username: 'aiko.mori', displayName: 'Aiko Mori', bio: 'A haiku before coffee. Every morning, no exceptions.' },
  { username: 'theo.lang', displayName: 'Theo Lang', bio: 'City poems written on the back of train tickets.' },
  { username: 'maya_okafor', displayName: 'Maya Okafor', bio: 'Grief, hope, and the long walk between them.' },
  { username: 'felix.hart', displayName: 'Felix Hart', bio: 'Retired sailor. Still counting waves.' },
  { username: 'ines.duarte', displayName: 'Inês Duarte', bio: 'Letters I never sent, finally finding readers.' },
  { username: 'sam.blake', displayName: 'Sam Blake', bio: 'Insomniac. Free verse at 3 a.m.' },
  { username: 'lena.voss', displayName: 'Lena Voss', bio: 'Seasons, gardens, small green miracles.' },
  { username: 'omar.haddad', displayName: 'Omar Haddad', bio: 'Music teacher. I hear poems before I write them.' },
  { username: 'rosie.quinn', displayName: 'Rosie Quinn', bio: 'Childhood summers and the friends who made them.' },
].map((u) => ({ ...u, email: `${u.username.replace(/[._]/g, '-')}@example.com` }));

// ---------- Стихи ----------

type DemoPoem = { title: string; author: string; tags: string[]; daysAgo: number; content: string };

const poems: DemoPoem[] = [
  // Clara Wren
  {
    title: 'The Lamp in the Hallway',
    author: 'clara.wren',
    tags: ['home', 'loneliness', 'night', 'memory'],
    daysAgo: 2,
    content: `You left one lamp burning —
it stays awake till morning
like a small yellow animal
guarding the hall.

I never switch it off.
Let it wait
with me.`,
  },
  {
    title: 'Kitchen Psalm',
    author: 'clara.wren',
    tags: ['home', 'family', 'faith', 'morning'],
    daysAgo: 19,
    content: `Blessed be the kettle and its patient hum,
blessed be the bread my mother taught me,
the chipped blue bowl, the crooked spoon,
the window full of Sunday.

If there is a heaven
it smells of onions softening in butter
and someone calling
"dinner's ready" twice.`,
  },
  {
    title: 'Inventory of an Empty House',
    author: 'clara.wren',
    tags: ['grief', 'home', 'memory', 'silence'],
    daysAgo: 41,
    content: `Three coats on hooks that no one wears.
A calendar stopped in March.
Your handwriting on the jam jars —
plum, plum, apricot.

I pack the plates in newspaper
and leave the jars.
Some things should stay
where they were loved.`,
  },

  // Jonah Reyes
  {
    title: 'Night Shift',
    author: 'jonah_reyes',
    tags: ['night', 'city', 'insomnia', 'loneliness'],
    daysAgo: 1,
    content: `The vending machine hums a hymn
to nobody in particular.
Fluorescent light, cold coffee,
a clock that refuses to hurry.

At 4 a.m. the whole city
belongs to us —
the bakers, the nurses, the drivers,
the quiet union of the awake.`,
  },
  {
    title: 'Recipe for a Long Drive',
    author: 'jonah_reyes',
    tags: ['travel', 'music', 'freedom', 'night'],
    daysAgo: 12,
    content: `Take one full tank, one empty road,
a radio that finds only static and old love songs.
Add a thermos. Add the moon.
Stir slowly with the windows down.

Serve at midnight
somewhere between two towns
whose names
you'll never remember.`,
  },
  {
    title: 'Gas Station, 2 A.M.',
    author: 'jonah_reyes',
    tags: ['night', 'travel', 'city'],
    daysAgo: 33,
    content: `The cashier reads a paperback
with the cover torn off.
Moths audition for the neon sign.

I buy gum I do not want
just to hear another voice
say "drive safe"
like it means it.`,
  },

  // Aiko Mori
  {
    title: 'Three Morning Haiku',
    author: 'aiko.mori',
    tags: ['haiku', 'morning', 'nature'],
    daysAgo: 0,
    content: `first light on the sill —
the cat and I both pretend
we are not hungry

steam from the teacup
writes a word in the cold air
and erases it

a sparrow lands, leaves —
the branch keeps nodding
long after`,
  },
  {
    title: 'Rain Haiku',
    author: 'aiko.mori',
    tags: ['haiku', 'rain', 'silence'],
    daysAgo: 9,
    content: `rain on the tin roof —
the whole house becomes
a drum for no one

puddle in the road
holding a piece of the sky
for the passing crows`,
  },
  {
    title: 'Winter Notes',
    author: 'aiko.mori',
    tags: ['haiku', 'winter', 'silence'],
    daysAgo: 27,
    content: `fresh snow on the path —
my footprints the only proof
that I went outside

the old pine creaks
under its white burden —
still it does not bow`,
  },

  // Theo Lang
  {
    title: 'Bus Stop',
    author: 'theo.lang',
    tags: ['city', 'loneliness', 'rain'],
    daysAgo: 4,
    content: `Seven strangers under one plastic roof,
each in a private weather.
A woman counts coins. A boy hums.
The timetable lies about everything.

When the bus arrives
we become, for one small moment,
a congregation —
then scatter back into the rain.`,
  },
  {
    title: 'Subway Psalm',
    author: 'theo.lang',
    tags: ['city', 'music', 'faith'],
    daysAgo: 22,
    content: `Under the city a saxophone
is praying in a minor key.
Commuters drop coins like confessions.

The train arrives, swallows us,
carries us through the dark
as if it knew
exactly where we belong.`,
  },
  {
    title: 'Rooftops',
    author: 'theo.lang',
    tags: ['city', 'dreams', 'night', 'freedom'],
    daysAgo: 48,
    content: `From up here the city
is a circuit board of small lives —
a window, a window, a window,
each one lit by someone's evening.

I used to want to leave.
Now I just want to know
who is laughing
on the fourth floor.`,
  },

  // Maya Okafor
  {
    title: 'What Grief Is Not',
    author: 'maya_okafor',
    tags: ['grief', 'hope', 'memory'],
    daysAgo: 3,
    content: `It is not a door that closes.
It is a house you learn to live in,
room by room,
until one day you open a window

and the air that comes in
smells like her garden,
and you are surprised to find
you are smiling.`,
  },
  {
    title: 'Small Hope',
    author: 'maya_okafor',
    tags: ['hope', 'morning', 'spring'],
    daysAgo: 16,
    content: `Not the big kind with trumpets.
The small kind —
a seed in a paper cup on the windowsill,
watered every morning out of habit

until one Tuesday
a green thread
pushes through the dirt
and says: yes.`,
  },
  {
    title: 'Letter to My Younger Self',
    author: 'maya_okafor',
    tags: ['letters', 'childhood', 'hope', 'time'],
    daysAgo: 37,
    content: `You will be fine.
Not soon, and not the way you planned,
but fine the way a river is fine
after it gives up being straight.

Keep the notebooks.
Call your grandmother more.
The thing you are afraid of
is smaller than your courage.`,
  },

  // Felix Hart
  {
    title: 'Counting Waves',
    author: 'felix.hart',
    tags: ['sea', 'time', 'memory'],
    daysAgo: 6,
    content: `Forty years I sailed
and never learned the number of the waves.
Now I sit on the harbour wall
and count them anyway —

one for each port,
one for each friend the sea kept,
one for the girl in Lisbon
who waved until I disappeared.`,
  },
  {
    title: 'The Lighthouse Keeper',
    author: 'felix.hart',
    tags: ['sea', 'loneliness', 'night', 'faith'],
    daysAgo: 24,
    content: `He talks to the light every evening
the way some men talk to God —
briefly, out of habit,
not expecting an answer.

And every night it answers
the only way it knows:
turning, turning,
telling the dark: not here, not here.`,
  },
  {
    title: 'Salt',
    author: 'felix.hart',
    tags: ['sea', 'nostalgia', 'free-verse'],
    daysAgo: 52,
    content: `There is salt in the seams of my coat
that no washing removes,
salt in my beard, my knuckles, my voice.

My grandson asks why I smell like the ocean.
I tell him: because it never
really
let me go.`,
  },

  // Inês Duarte
  {
    title: 'Unsent, No. 1',
    author: 'ines.duarte',
    tags: ['letters', 'romance', 'memory'],
    daysAgo: 5,
    content: `I still set two cups out
some mornings, by mistake.
The second one goes cold
in the shape of your hands.

I am not writing to ask you back.
I am writing because the cup
deserves
to be explained.`,
  },
  {
    title: 'Unsent, No. 7',
    author: 'ines.duarte',
    tags: ['letters', 'romance', 'autumn'],
    daysAgo: 20,
    content: `The leaves outside your old window
turned red again this year.
I thought you should know.

Some things go on
being beautiful
without permission
from either of us.`,
  },
  {
    title: 'Postcard from a City You Never Saw',
    author: 'ines.duarte',
    tags: ['travel', 'letters', 'loneliness', 'city'],
    daysAgo: 44,
    content: `The trams here are yellow and slow.
The old men argue about football.
Someone sells roasted chestnuts on every corner.

I bought two bags out of habit.
I ate yours on the bridge
and told the river
everything.`,
  },

  // Sam Blake
  {
    title: '3:07 A.M.',
    author: 'sam.blake',
    tags: ['insomnia', 'night', 'free-verse', 'silence'],
    daysAgo: 1,
    content: `The fridge clicks on like a thought I didn't ask for.
The ceiling has nothing new to say.
Somewhere a dog negotiates with the moon.

I make a list of everything I regret
and fall asleep
somewhere around
item four.`,
  },
  {
    title: 'Ode to the Snooze Button',
    author: 'sam.blake',
    tags: ['morning', 'free-verse', 'time'],
    daysAgo: 14,
    content: `Small merciful god of nine more minutes,
you who stand between me and the world,
I bring you my offering:
one hand, flung blindly.

You never judge.
You only ask
the question I cannot answer —
again?`,
  },
  {
    title: 'Static',
    author: 'sam.blake',
    tags: ['insomnia', 'dreams', 'music'],
    daysAgo: 31,
    content: `When I can't sleep I tune the old radio
between stations
and listen to the static —
the sound, they say, of the universe beginning.

It's comforting, somehow,
to know that even the beginning of everything
was noisy
and couldn't settle down.`,
  },

  // Lena Voss
  {
    title: 'Garden After Rain',
    author: 'lena.voss',
    tags: ['nature', 'rain', 'spring', 'silence'],
    daysAgo: 2,
    content: `The roses wear their raindrops
like borrowed jewellery.
A snail crosses the path
with the patience of a monk.

Everything smells new.
Even the old fence
looks like it's thinking
about blooming.`,
  },
  {
    title: 'October Inventory',
    author: 'lena.voss',
    tags: ['autumn', 'nature', 'time'],
    daysAgo: 18,
    content: `Apples: too many.
Wasps: drunk on them.
Leaves: undecided between red and gold.
Me: undecided between staying in and going out.

The garden decides for me —
it lets go of everything, beautifully,
and asks me
to watch.`,
  },
  {
    title: 'First Frost',
    author: 'lena.voss',
    tags: ['winter', 'nature', 'morning'],
    daysAgo: 39,
    content: `Overnight the lawn turned silver
and every blade stood still,
as if the garden were holding its breath
for a photograph.

I walked out barefoot, foolish,
just to leave
one warm footprint
in the cold.`,
  },

  // Omar Haddad
  {
    title: 'Scales',
    author: 'omar.haddad',
    tags: ['music', 'childhood', 'time'],
    daysAgo: 7,
    content: `Every afternoon a child
climbs the C major scale
like a staircase in an old house —
careful, then braver, then running.

I have taught this for thirty years
and still it moves me:
eight small steps
from silence to song.`,
  },
  {
    title: 'The Cello in the Corner',
    author: 'omar.haddad',
    tags: ['music', 'silence', 'grief'],
    daysAgo: 26,
    content: `My father's cello leans in the corner
like a tired man waiting for a train.
Nobody plays it now.

But some evenings, when the trucks go by,
its strings hum softly —
answering the street
in his voice.`,
  },
  {
    title: 'Ballad for a Broken Radio',
    author: 'omar.haddad',
    tags: ['music', 'nostalgia', 'home'],
    daysAgo: 50,
    content: `It only plays one station now,
the one my mother loved —
old songs about leaving
and coming home again.

We could fix it.
We never will.
Some things are perfect
only when they're broken.`,
  },

  // Rosie Quinn
  {
    title: 'Summer of the Tree House',
    author: 'rosie.quinn',
    tags: ['childhood', 'friendship', 'nostalgia'],
    daysAgo: 3,
    content: `Six planks, a rope, a stolen blanket,
a sign that said NO GROWN-UPS
in letters like falling leaves.

We ruled the whole world from up there
for one July —
two queens of nothing,
perfectly happy.`,
  },
  {
    title: 'Best Friend',
    author: 'rosie.quinn',
    tags: ['friendship', 'childhood', 'time'],
    daysAgo: 21,
    content: `We swore on a jar of fireflies
to be friends forever.
Then we let them go,
because even then we knew

some promises are kept
by opening your hands.
She still calls on my birthday.
The fireflies, I think, would approve.`,
  },
  {
    title: 'Chalk',
    author: 'rosie.quinn',
    tags: ['childhood', 'rain', 'memory'],
    daysAgo: 46,
    content: `We drew a city on the pavement —
houses, rivers, a dragon, a sun —
and the rain came
and took it all away by evening.

We weren't sad.
We had more chalk.
I wish I'd stayed that kind
of rich.`,
  },
];

// ---------- Комментарии ----------

const comments = [
  'That last line stopped me cold.',
  'I read this three times in a row.',
  'Quiet and devastatingly precise.',
  'This feels like it was written about my own family.',
  'The imagery here is beautiful.',
  'I want to print this and put it on my fridge.',
  'Saving this one. Thank you for sharing it.',
  'The ending turned everything around for me.',
  'So simple, and yet it says so much.',
  'This made my morning.',
  'I can almost smell this poem.',
  'Your best one yet, honestly.',
  'The rhythm of the third stanza is perfect.',
  'I needed to read this today.',
  'Such a tender way to talk about something so heavy.',
  'This is exactly how it feels. Exactly.',
  'Love the restraint here.',
  'Sent this to my sister. She cried.',
];

const replies = [
  'Thank you, that means a lot.',
  'Same here — it hit me hard too.',
  'Agreed, that line is everything.',
  'Thank you for reading so closely.',
  'Glad it found you at the right time.',
];

// ---------- Заполнение ----------

async function seedTags() {
  for (const tag of tags) {
    await prisma.tag.upsert({ where: { slug: tag.slug }, update: { name: tag.name }, create: tag });
  }
  const all = await prisma.tag.findMany({ where: { slug: { in: tags.map((t) => t.slug) } } });
  return new Map(all.map((t) => [t.slug, t]));
}

async function seedUsers() {
  const passwordHash = await argon2.hash(DEMO_PASSWORD);
  const created: User[] = [];
  for (const u of users) {
    created.push(
      await prisma.user.upsert({
        where: { email: u.email },
        update: { displayName: u.displayName, bio: u.bio },
        create: { ...u, passwordHash, createdAt: daysAgo(60) },
      }),
    );
  }
  return created;
}

async function main() {
  console.log('Tags...');
  const tagBySlug = await seedTags();

  console.log('Demo users...');
  const demoUsers = await seedUsers();
  const userByName = new Map(demoUsers.map((u) => [u.username, u]));

  console.log('Removing previous demo poems...');
  await prisma.poem.deleteMany({ where: { authorId: { in: demoUsers.map((u) => u.id) } } });

  console.log('Poems, likes, comments...');
  for (const p of poems) {
    const author = userByName.get(p.author)!;
    const publishedAt = daysAgo(p.daysAgo);
    const others = demoUsers.filter((u) => u.id !== author.id);

    const poem = await prisma.poem.create({
      data: {
        title: p.title,
        content: p.content,
        status: 'PUBLISHED',
        viewCount: randomInt(40, 900),
        publishedAt,
        createdAt: new Date(publishedAt.getTime() - DAY),
        authorId: author.id,
        tags: { create: p.tags.map((slug) => ({ tagId: tagBySlug.get(slug)!.id })) },
      },
    });

    // Лайки: у каждого стиха своя «популярность» — от 20% до 90% читателей
    const popularity = 0.2 + random() * 0.7;
    await prisma.like.createMany({
      data: others.filter(() => random() < popularity).map((u) => ({ poemId: poem.id, userId: u.id })),
    });

    // Комментарии: 1–4, иногда с ответом автора стиха
    const commentAuthors = shuffle(others).slice(0, randomInt(1, 5));
    for (const commenter of commentAuthors) {
      const createdAt = notInFuture(new Date(publishedAt.getTime() + randomInt(1, 48) * 60 * 60 * 1000));
      const comment = await prisma.comment.create({
        data: { content: pick(comments), authorId: commenter.id, poemId: poem.id, createdAt },
      });

      // Лайки комментария
      await prisma.commentLike.createMany({
        data: shuffle(others.filter((u) => u.id !== commenter.id))
          .slice(0, randomInt(0, 5))
          .map((u) => ({ userId: u.id, commentId: comment.id })),
      });

      if (random() < 0.35) {
        await prisma.comment.create({
          data: {
            content: pick(replies),
            authorId: author.id,
            poemId: poem.id,
            parentId: comment.id,
            createdAt: notInFuture(new Date(createdAt.getTime() + randomInt(1, 12) * 60 * 60 * 1000)),
          },
        });
      }
    }
  }

  console.log('Follows...');
  const follows = demoUsers.flatMap((follower) =>
    demoUsers
      .filter((u) => u.id !== follower.id && u.username !== 'demo' && random() < 0.45)
      .map((u) => ({ followerId: follower.id, followingId: u.id })),
  );
  await prisma.follow.createMany({ data: follows, skipDuplicates: true });

  console.log(`Done! ${poems.length} poems by ${demoUsers.length - 1} authors.`);
  console.log(`Log in as demo@example.com / ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
