#!/bin/bash

# Seed sample events into the event-service database
API="http://127.0.0.1:5002/events"

echo "Adding sample events..."

# Event 1
curl -s -X POST $API -H "Content-Type: application/json" -d '{
  "title": "Tech Conference 2026",
  "description": "India'\''s biggest technology conference featuring the latest in AI, Cloud, and DevOps.",
  "date": "2026-02-15T10:00:00.000Z",
  "location": "TechPark Arena, Delhi",
  "price": 999,
  "category": "Technology",
  "availableTickets": 500,
  "imageUrl": "https://images.unsplash.com/photo-1522199755839-a2bacb67c546?auto=format&fit=crop&w=1200&q=60"
}' && echo " - Tech Conference added"

# Event 2
curl -s -X POST $API -H "Content-Type: application/json" -d '{
  "title": "Startup Workshop",
  "description": "Hands-on workshop on MVP development and pitching to investors.",
  "date": "2026-01-25T09:00:00.000Z",
  "location": "CoWork Studio, Pune",
  "price": 299,
  "category": "Business",
  "availableTickets": 100,
  "imageUrl": "https://images.unsplash.com/photo-504384308090-c894fdcc538d?auto=format&fit=crop&w=1200&q=60"
}' && echo " - Startup Workshop added"

# Event 3
curl -s -X POST $API -H "Content-Type: application/json" -d '{
  "title": "Classical Evening",
  "description": "An evening of classical maestros performing timeless pieces.",
  "date": "2026-02-01T18:00:00.000Z",
  "location": "Heritage Hall, Kolkata",
  "price": 799,
  "category": "Music",
  "availableTickets": 200,
  "imageUrl": "https://images.unsplash.com/photo-1497032628192-86f99bcd76bc?auto=format&fit=crop&w=1200&q=60"
}' && echo " - Classical Evening added"

# Event 4
curl -s -X POST $API -H "Content-Type: application/json" -d '{
  "title": "Food Carnival",
  "description": "Taste the best street food and desserts from around India.",
  "date": "2026-02-10T11:00:00.000Z",
  "location": "Seaside Market, Mumbai",
  "price": 199,
  "category": "Food",
  "availableTickets": 1000,
  "imageUrl": "https://images.unsplash.com/photo-1504754524776-8f4f37790ca0?auto=format&fit=crop&w=1200&q=60"
}' && echo " - Food Carnival added"

# Event 5
curl -s -X POST $API -H "Content-Type: application/json" -d '{
  "title": "Beach Music Fest",
  "description": "Party by the waves with live DJs and amazing beach vibes!",
  "date": "2026-03-01T16:00:00.000Z",
  "location": "Miramar Beach, Goa",
  "price": 599,
  "category": "Music",
  "availableTickets": 2000,
  "imageUrl": "https://images.unsplash.com/photo-1521334884684-d80222895322?auto=format&fit=crop&w=1200&q=60"
}' && echo " - Beach Music Fest added"

# Event 6
curl -s -X POST $API -H "Content-Type: application/json" -d '{
  "title": "Hyderabad Comic Con",
  "description": "Cosplay, merch, panels, and tons of fandom fun.",
  "date": "2026-02-20T10:00:00.000Z",
  "location": "Hitex, Hyderabad",
  "price": 699,
  "category": "Entertainment",
  "availableTickets": 5000,
  "imageUrl": "https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=1200&q=60"
}' && echo " - Hyderabad Comic Con added"

# Event 7
curl -s -X POST $API -H "Content-Type: application/json" -d '{
  "title": "Stand-up Night",
  "description": "Fresh comedy sets from rising comedians.",
  "date": "2026-01-20T20:00:00.000Z",
  "location": "Indiranagar Club, Bengaluru",
  "price": 349,
  "category": "Comedy",
  "availableTickets": 150,
  "imageUrl": "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=60"
}' && echo " - Stand-up Night added"

# Event 8
curl -s -X POST $API -H "Content-Type: application/json" -d '{
  "title": "Data Science Meetup",
  "description": "Talks on ML ops, LLMs, and production deployments.",
  "date": "2026-01-30T14:00:00.000Z",
  "location": "TechHub, Ahmedabad",
  "price": 199,
  "category": "Technology",
  "availableTickets": 80,
  "imageUrl": "https://images.unsplash.com/photo-1518779578993-ec3579fee39f?auto=format&fit=crop&w=1200&q=60"
}' && echo " - Data Science Meetup added"

echo ""
echo "Done! All events have been added."
echo ""
echo "Verifying events..."
curl -s $API | head -500
