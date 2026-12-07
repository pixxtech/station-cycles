import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import Banner from '../models/Banner.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  const originalActiveBanners = [
    {
      legacyBannerId: 195,
      title: 'Black Friday Special Offer - Trek Marlin Mountain Bike £450.00',
      image: '/images/uploads/flashbanner/9112026153547.png',
      link: '#',
      active: true,
      priority: 1
    },
    {
      legacyBannerId: 216,
      title: 'Black Friday Special Offer - Giant Talon Mountain Bike £325.00',
      image: '/images/uploads/flashbanner/9112026153744.png',
      link: '#',
      active: true,
      priority: 2
    },
    {
      legacyBannerId: 161,
      title: 'Special Offer - Get Up To 10% Off On All Accessories',
      image: '/images/uploads/flashbanner/2732023140028.jpg',
      link: '#',
      active: true,
      priority: 3
    }
  ];

  for (const banner of originalActiveBanners) {
    await Banner.updateOne(
      { legacyBannerId: banner.legacyBannerId },
      { $set: banner },
      { upsert: true, runValidators: true }
    );
  }
  console.log('Updated the 3 legacy banners without deleting other banners:');
  console.log(originalActiveBanners);

  await mongoose.disconnect();
}

run().catch(console.error);
