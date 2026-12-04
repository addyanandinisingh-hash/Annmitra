import { getPrisma, disconnectPrisma } from '../src/lib/prisma.js';

const categories = [
  { slug: 'vegetables', name: 'Vegetables', icon: '🥕' },
  { slug: 'fruits', name: 'Fruits', icon: '🍎' },
  { slug: 'grains', name: 'Grains', icon: '🌾' },
  { slug: 'pulses', name: 'Pulses', icon: '🫘' },
  { slug: 'spices', name: 'Spices', icon: '🌶️' },
  { slug: 'flowers', name: 'Flowers', icon: '🌻' },
];

async function main() {
  const prisma = getPrisma();

  for (const category of categories) {
    await prisma.cropCategory.upsert({
      where: { slug: category.slug },
      update: {
        name: category.name,
        icon: category.icon,
      },
      create: category,
    });
  }

  console.log(`Successfully seeded ${categories.length} categories.`);
}

try {
  await main();
} catch (error) {
  console.error('Category seeding failed:', error.message);
  process.exitCode = 1;
} finally {
  await disconnectPrisma();
}
