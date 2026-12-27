<?php

class SpotmapPublicTest extends WP_Ajax_UnitTestCase
{
    private static Spotmap_Public $public;

    public static function setUpBeforeClass(): void
    {
        parent::setUpBeforeClass();
        require_once dirname(__DIR__) . '/public/class-spotmap-public.php';
        require_once dirname(__DIR__) . '/admin/class-spotmap-admin.php';
        self::$public = new Spotmap_Public();
    }

    protected function setUp(): void
    {
        parent::setUp();
    }

    private const SHORTCODE_DEFAULTS = [
        'height' => 375,
        'mapcenter' => '46,8,7',
        'width' => 'full',
        'color' => 'purple,orange',
        'splitlines' => '6,24',
        'maps' => 'openstreetmap,opentopomap',
        'map-overlays' => null,
        'filter-points' => 9,
    ];

    /**
     * @dataProvider empty_shortcode_attributes_provider
     */
    public function test_normalize_spotmap_attributes_uses_supplied_defaults($atts): void
    {
        $result = self::$public->normalize_spotmap_attributes($atts, self::SHORTCODE_DEFAULTS, ['feed-a', 'feed-b']);

        $this->assertSame(375, $result['height']);
        $this->assertSame('46,8,7', $result['mapcenter']);
        $this->assertSame('full', $result['width']);
        $this->assertSame(['feed-a', 'feed-b'], $result['feeds']);
        $this->assertSame(['purple', 'orange'], $result['colors']);
        $this->assertSame(['6', '24'], $result['splitlines']);
        $this->assertSame(['openstreetmap', 'opentopomap'], $result['maps']);
        $this->assertNull($result['map-overlays']);
        $this->assertSame(9, $result['filter-points']);
    }

    public static function empty_shortcode_attributes_provider(): array
    {
        return [
            'empty array' => [[]],
            'WordPress omitted attributes' => [''],
        ];
    }

    /**
     * @dataProvider list_shortcode_attributes_provider
     */
    public function test_normalize_spotmap_attributes_resolves_lists(string $attribute): void
    {
        $result = self::$public->normalize_spotmap_attributes(
            [$attribute => 'first,,third,'],
            self::SHORTCODE_DEFAULTS,
            []
        );
        $this->assertSame(['first', 'third'], $result[$attribute]);

        $values = [2 => 'first', 4 => 'third'];
        $result = self::$public->normalize_spotmap_attributes([$attribute => $values], self::SHORTCODE_DEFAULTS, []);
        $this->assertSame($values, $result[$attribute]);

        $result = self::$public->normalize_spotmap_attributes([$attribute => ''], self::SHORTCODE_DEFAULTS, []);
        $this->assertSame([], $result[$attribute]);
    }

    /**
     * Test that the string "0" is preserved and not treated as falsy.
     * This is a regression test for issue where splitlines="0" was being removed
     * during normalization because empty("0") returns true in PHP.
     */
    public function test_normalize_spotmap_attributes_preserves_zero_string_in_lists(): void
    {
        $result = self::$public->normalize_spotmap_attributes(
            ['splitlines' => '0'],
            self::SHORTCODE_DEFAULTS,
            []
        );
        $this->assertSame(['0'], $result['splitlines'], 'splitlines="0" should be preserved as ["0"]');

        $result = self::$public->normalize_spotmap_attributes(
            ['splitlines' => '0,0'],
            self::SHORTCODE_DEFAULTS,
            []
        );
        $this->assertSame(['0', '0'], $result['splitlines'], 'splitlines="0,0" should be preserved');

        $result = self::$public->normalize_spotmap_attributes(
            ['colors' => '0'],
            self::SHORTCODE_DEFAULTS,
            []
        );
        $this->assertSame(['0'], $result['colors'], 'colors="0" should be preserved as ["0"]');
    }

    public static function list_shortcode_attributes_provider(): array
    {
        return [
            'feeds' => ['feeds'],
            'splitlines' => ['splitlines'],
            'colors' => ['colors'],
            'gpx-name' => ['gpx-name'],
            'gpx-url' => ['gpx-url'],
            'gpx-color' => ['gpx-color'],
            'maps' => ['maps'],
            'map-overlays' => ['map-overlays'],
        ];
    }

    /**
     * @dataProvider flag_shortcode_attributes_provider
     */
    public function test_normalize_spotmap_attributes_resolves_flags(string $attribute): void
    {
        $cases = [
            'omitted' => [[], false],
            'bare flag' => [[$attribute], true],
            'explicit false' => [[$attribute => false], false],
            'explicit string value' => [[$attribute => 'false'], 'false'],
            'bare and explicit value' => [[$attribute, $attribute => '30'], '30'],
            'bare and empty value' => [[$attribute, $attribute => ''], true],
        ];
        foreach ($cases as $name => [$atts, $expected]) {
            $result = self::$public->normalize_spotmap_attributes($atts, self::SHORTCODE_DEFAULTS, []);
            $this->assertSame($expected, $result[$attribute], $name);
        }
    }

    public static function flag_shortcode_attributes_provider(): array
    {
        return [
            'auto-reload' => ['auto-reload'],
            'debug' => ['debug'],
            'last-point' => ['last-point'],
        ];
    }

    public function test_normalize_spotmap_attributes_preserves_explicit_values_without_mutating_inputs(): void
    {
        $atts = [
            'height' => '500',
            'filter-points' => '0',
            'feeds' => [],
            'fullscreen-button' => false,
            'date' => '2026-12-01',
            'date-range-from' => '2026-11-01',
        ];
        $original = $atts;
        $defaults = self::SHORTCODE_DEFAULTS;

        $result = self::$public->normalize_spotmap_attributes($atts, $defaults, ['default-feed']);

        foreach ($atts as $key => $value) {
            $this->assertSame($value, $result[$key], $key);
        }
        $this->assertSame($original, $atts);
        $this->assertSame(self::SHORTCODE_DEFAULTS, $defaults);
    }

    public function test_normalize_spotmap_attributes_discards_unsupported_attributes(): void
    {
        $result = self::$public->normalize_spotmap_attributes(
            ['custom' => 'unsupported', 'import-min-distance' => 100, 'debug'],
            self::SHORTCODE_DEFAULTS,
            []
        );

        $this->assertArrayNotHasKey('custom', $result);
        $this->assertArrayNotHasKey('import-min-distance', $result);
        $this->assertArrayNotHasKey(0, $result);
        $this->assertTrue($result['debug']);
    }

    // --- get_positions (AJAX handler) ---

    /**
     * Capture the JSON sent by wp_send_json before it calls wp_die.
     *
     * WP_Ajax_UnitTestCase's dieHandler calls ob_get_clean() and stores output
     * in $this->_last_response, then throws WPAjaxDieContinueException.
     */
    private function capture_positions(): array
    {
        $this->_last_response = '';
        ob_start();
        try {
            self::$public->get_positions();
        } catch (\WPDieException $e) {
            // dieHandler already cleaned the buffer into $this->_last_response.
        }
        return json_decode($this->_last_response, true) ?? [];
    }

    public function test_get_positions_returns_empty_when_no_feeds_in_post(): void
    {
        $_POST = [];

        $data = $this->capture_positions();

        $this->assertFalse($data['error']);
        $this->assertTrue($data['empty']);
    }

    public function test_get_positions_returns_error_for_unknown_feed(): void
    {
        $_POST = [ 'feeds' => [ 'nonexistent-feed' ] ];

        $data = $this->capture_positions();

        $this->assertTrue($data['error']);
    }

    public function test_get_positions_returns_points_for_known_feed(): void
    {
        // Insert a point so the feed exists in the DB.
        $db = new Spotmap_Database();
        $db->insert_point([
            'feedName'       => 'ajax-test-feed',
            'feedId'         => 'fid-ajax',
            'messageType'    => 'OK',
            'unixTime'       => 1700002000,
            'latitude'       => 47.0,
            'longitude'      => 8.0,
            'modelId'        => 'SPOT-X',
            'messengerName'  => 'Device',
            'messageContent' => '',
        ]);

        $_POST = [ 'feeds' => [ 'ajax-test-feed' ] ];

        $data = $this->capture_positions();

        $this->assertIsArray($data);
        $this->assertNotEmpty($data);
    }

    // --- parse_gpx_tracks ---

    /**
     * Test that GPX tracks are parsed with correct property names.
     *
     * This is a regression test for issue #242: GPX track popup titles showed
     * "undefined" because the shortcode parser was using 'title' instead of 'name'.
     */
    public function test_parse_gpx_tracks_creates_name_property(): void
    {
        $result = self::$public->parse_gpx_tracks(
            [ 'https://example.com/track1.gpx' ],
            [ 'My Track 1' ],
            [ '#FF0000' ]
        );

        $this->assertCount( 1, $result );
        $this->assertArrayHasKey( 'name', $result[0] );
        $this->assertArrayHasKey( 'url', $result[0] );
        $this->assertArrayHasKey( 'color', $result[0] );
        $this->assertEquals( 'My Track 1', $result[0]['name'] );
        $this->assertEquals( 'https://example.com/track1.gpx', $result[0]['url'] );
        $this->assertEquals( '#FF0000', $result[0]['color'] );
    }

    public function test_parse_gpx_tracks_returns_empty_array_when_no_urls(): void
    {
        $result = self::$public->parse_gpx_tracks( [], [], [] );

        $this->assertIsArray( $result );
        $this->assertEmpty( $result );
    }

    public function test_parse_gpx_tracks_fills_missing_names_with_default(): void
    {
        $result = self::$public->parse_gpx_tracks(
            [ 'https://example.com/track1.gpx', 'https://example.com/track2.gpx' ],
            [],
            [ '#FF0000', '#00FF00' ]
        );

        $this->assertCount( 2, $result );
        $this->assertEquals( 'GPX', $result[0]['name'] );
        $this->assertEquals( 'GPX', $result[1]['name'] );
    }

    public function test_parse_gpx_tracks_fills_missing_names_by_repeating_first(): void
    {
        $result = self::$public->parse_gpx_tracks(
            [ 'https://example.com/track1.gpx', 'https://example.com/track2.gpx', 'https://example.com/track3.gpx' ],
            [ 'Track A' ],
            [ '#FF0000', '#00FF00', '#0000FF' ]
        );

        $this->assertCount( 3, $result );
        $this->assertEquals( 'Track A', $result[0]['name'] );
        $this->assertEquals( 'Track A', $result[1]['name'] );
        $this->assertEquals( 'Track A', $result[2]['name'] );
    }

    public function test_parse_gpx_tracks_cycles_colors_when_missing(): void
    {
        $result = self::$public->parse_gpx_tracks(
            [ 'https://example.com/track1.gpx', 'https://example.com/track2.gpx', 'https://example.com/track3.gpx' ],
            [ 'Track 1', 'Track 2', 'Track 3' ],
            [ '#FF0000' ]
        );

        $this->assertCount( 3, $result );
        $this->assertEquals( '#FF0000', $result[0]['color'] );
        $this->assertEquals( '#FF0000', $result[1]['color'] );
        $this->assertEquals( '#FF0000', $result[2]['color'] );
    }

    public function test_parse_gpx_tracks_cycles_colors_with_multiple_colors(): void
    {
        $result = self::$public->parse_gpx_tracks(
            [ 'https://example.com/track1.gpx', 'https://example.com/track2.gpx', 'https://example.com/track3.gpx', 'https://example.com/track4.gpx' ],
            [ 'T1', 'T2', 'T3', 'T4' ],
            [ '#FF0000', '#00FF00' ]
        );

        $this->assertCount( 4, $result );
        $this->assertEquals( '#FF0000', $result[0]['color'] );
        $this->assertEquals( '#00FF00', $result[1]['color'] );
        $this->assertEquals( '#FF0000', $result[2]['color'] );
        $this->assertEquals( '#00FF00', $result[3]['color'] );
    }
}
