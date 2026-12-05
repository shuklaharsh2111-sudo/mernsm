import mongoose from 'mongoose';
import userSchema from '../admin/UserModels.js';

const Finance = mongoose.models.Finance || mongoose.model('Finance', userSchema, 'finances');

export default Finance;