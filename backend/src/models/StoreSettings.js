import mongoose from 'mongoose';

const storeSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'default' },
    storeName: { type: String, default: 'Station Bicycles' },
    siteTitle: { type: String, default: 'Station Bicycles |Used Bicycle |Repair Bicycle |Kids bicycle' },
    email: { type: String, default: 'info@stationbicycles.co.uk' },
    phone: { type: String, default: '020 8520 6988' },
    whatsapp: { type: String, default: '+44 7460 306205' },
    address: { type: String, default: '1 Upper Walthamstow Road, London E17 3QG' },
    openingHoursMonSat: { type: String, default: '9:30am - 6:30pm' },
    openingHoursSunHol: { type: String, default: '11:00am - 6:00pm' },
    currencySymbol: { type: String, default: '£' },
    lowStockWarnLevel: { type: Number, default: 5 },
    // Dates (YYYY-MM-DD) when the workshop takes no online bookings, e.g. Christmas Day.
    bookingBlockedDates: { type: [String], default: [] },
    // Staging/development only: WhatsApp numbers that get their real messages during tests (digits, e.g. 447...).
    // Every other message still goes to the test number. Not used in production.
    whatsappTestNumbers: { type: [String], default: [] },
    // Staging/development only, switched on in Admin > WhatsApp Log: every WhatsApp goes to its real number,
    // as on the live website. Off by default. Not used in production (there it is always so).
    whatsappSendToAll: { type: Boolean, default: false },
    // Staging/development only, switched on in Admin > Email Log: order/booking emails go to their real
    // recipients, as on the live website, instead of EMAIL_REDIRECT_TO. Off by default. Not used in production.
    emailSendToAll: { type: Boolean, default: false },
    metaDescription: {
      type: String,
      default: 'Station Bicycle Walthamstow provide New and Second hand bicycles with all accessories & service facility on discounted prices. Deal in all type of cycles Brand.'
    }
  },
  { timestamps: true }
);

export default mongoose.model('StoreSettings', storeSettingsSchema);
