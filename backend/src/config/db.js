import mongoose from 'mongoose';

let isConnected = false;

export const connectDB = async () => {
  if (isConnected && mongoose.connection.readyState === 1) return;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not defined in .env');

  await mongoose.connect(uri);
  isConnected = true;
  console.log('MongoDB connected:', mongoose.connection.name);
};
