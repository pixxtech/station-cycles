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
    metaDescription: {
      type: String,
      default: 'Station Bicycle Walthamstow provide New and Second hand bicycles with all accessories & service facility on discounted prices. Deal in all type of cycles Brand.'
    }
  },
  { timestamps: true }
);

export default mongoose.model('StoreSettings', storeSettingsSchema);
