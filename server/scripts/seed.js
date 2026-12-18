import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { Project } from '../src/models/Project.js';
import { allDemoFixtures } from '../src/fixtures/demoFixtures.js';

async function seed() {
  try {
    await mongoose.connect(env.MONGODB_URI);
    console.log('Connected to MongoDB for seeding');

    for (const fixture of allDemoFixtures) {
      const existing = await Project.findOne({ name: fixture.name });
      if (existing) {
        console.log(`Skipping existing demo project: ${fixture.name}`);
      } else {
        await Project.create({ ...fixture, revision: 1 });
        console.log(`Seeded demo project: ${fixture.name}`);
      }
    }

    await mongoose.disconnect();
    console.log('Seed completed');
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err);
    process.exit(1);
  }
}

seed();
