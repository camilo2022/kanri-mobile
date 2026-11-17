<?php

namespace PruebasBackend\Feature;

use App\Models\Trademark;
use App\Services\FileService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use PruebasBackend\BackendTestCase;

/** Las imágenes nuevas se guardan como WebP, reducidas a 1000 px como máximo. */
class ImageWebpTest extends BackendTestCase
{
    /** @dataProvider imagenes */
    public function test_las_imagenes_se_guardan_como_webp(string $nombre): void
    {
        Storage::fake('public');
        $marca = Trademark::query()->firstOrFail();

        $archivo = app(FileService::class)->save($marca, UploadedFile::fake()->image($nombre, 2400, 1200), 2, 9, 'public', 'trademark');

        $this->assertStringEndsWith('.webp', $archivo->getRawOriginal('path'));
        $this->assertSame('image/webp', $archivo->mime);
        Storage::disk('public')->assertExists($archivo->getRawOriginal('path'));
        [$ancho, $alto] = getimagesize(Storage::disk('public')->path($archivo->getRawOriginal('path')));
        $this->assertSame([1000, 500], [$ancho, $alto], 'Debe reducirse proporcionalmente a 1000 px de ancho máximo.');
    }

    public static function imagenes(): array
    {
        return ['png' => ['logo.png'], 'jpg' => ['logo.jpg']];
    }

    public function test_una_imagen_pequena_no_se_amplia(): void
    {
        Storage::fake('public');
        $archivo = app(FileService::class)->save(Trademark::query()->firstOrFail(), UploadedFile::fake()->image('p.png', 120, 80), 2, 9, 'public', 'trademark');
        $this->assertSame([120, 80], array_slice(getimagesize(Storage::disk('public')->path($archivo->getRawOriginal('path'))), 0, 2));
    }
}
