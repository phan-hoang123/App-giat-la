package com.giatchan.booking.controller;

import com.giatchan.booking.dto.PublicBookingDtos.CreatePublicBookingRequest;
import com.giatchan.booking.service.PublicBookingService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/public")
public class PublicBookingController {

    private final PublicBookingService publicBookingService;

    public PublicBookingController(PublicBookingService publicBookingService) {
        this.publicBookingService = publicBookingService;
    }

    @PostMapping("/bookings")
    public ResponseEntity<?> createPublicBooking(@RequestBody CreatePublicBookingRequest body) {
        return ResponseEntity.ok(publicBookingService.createPublicBooking(body));
    }

    @GetMapping("/bookings/track")
    public ResponseEntity<?> trackBooking(@RequestParam("q") String q) {
        return ResponseEntity.ok(publicBookingService.trackBooking(q));
    }

    @GetMapping("/prices")
    public ResponseEntity<?> getPublicPrices() {
        return ResponseEntity.ok(publicBookingService.getPublicPrices());
    }

    @GetMapping("/summary")
    public ResponseEntity<?> getPublicSummary() {
        return ResponseEntity.ok(publicBookingService.getPublicSummary());
    }
}
