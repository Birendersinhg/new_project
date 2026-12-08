// Every time the app stores or compares (bid time, market open/close, "today") is Indian time.
// A server running in UTC (most hosts) would otherwise stamp a 2:57 PM bid as 9:27 AM.
// Must be imported before anything that reads the clock or opens the database.
process.env.TZ = process.env.APP_TIMEZONE || 'Asia/Kolkata';
