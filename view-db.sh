#!/bin/bash
# Script to view all MongoDB data

echo "======================================"
echo "  DATABASE OVERVIEW"
echo "======================================"

echo ""
echo "--- eventify-auth: Users ---"
docker exec microservices-eventify-mongo mongosh --quiet --eval "
use('eventify-auth');
let users = db.users.find().toArray();
print('Count: ' + users.length);
users.forEach(u => printjson(u));
"

echo ""
echo "--- eventify-users: UserProfiles ---"
docker exec microservices-eventify-mongo mongosh --quiet --eval "
use('eventify-users');
let profiles = db.userprofiles.find().toArray();
print('Count: ' + profiles.length);
profiles.forEach(p => printjson(p));
"

echo ""
echo "--- eventify-events: Events ---"
docker exec microservices-eventify-mongo mongosh --quiet --eval "
use('eventify-events');
let events = db.events.find().limit(5).toArray();
print('Total Events: ' + db.events.countDocuments());
print('Showing first 5:');
events.forEach(e => printjson({title: e.title, location: e.location, price: e.price, date: e.date}));
"

echo ""
echo "--- eventify-bookings: Bookings ---"
docker exec microservices-eventify-mongo mongosh --quiet --eval "
use('eventify-bookings');
let bookings = db.bookings.find().toArray();
print('Count: ' + bookings.length);
bookings.forEach(b => printjson(b));
"
