import mongoose from 'mongoose';
export async function connectDb(uri) { mongoose.set('strictQuery', true); await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 }); }
export const dbHealth = () => ({ state: ['disconnected', 'connected', 'connecting', 'disconnecting'][mongoose.connection.readyState], name: mongoose.connection.name });
