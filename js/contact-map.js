// CIU contact map: the lower 48 laid out as a lit dispatch table, with lines of
// reach lifting off the plain and landing on headquarters in Alton.
// State outlines are the same projected, simplified shapes as assets/us-wire.svg
// (PublicaMundi U.S. states GeoJSON). The lines illustrate national reach and do
// not mark office locations. Canvas 2D, no dependencies; the static SVG map in
// the page stays in place whenever this script or the canvas is unavailable.
(function () {
  'use strict';
  const figure = document.querySelector('[data-dispatch]');
  if (!figure) return;
  const stage = figure.querySelector('.dispatch__stage');
  // two layers: the plain (masked into the night by CSS) and the light above it
  const ground = stage.querySelector('.dispatch__ground');
  const canvas = stage.querySelector('.dispatch__canvas');
  const tag = stage.querySelector('.dispatch__tag');
  const ctx = canvas && canvas.getContext && canvas.getContext('2d');
  const gtx = ground && ground.getContext && ground.getContext('2d');
  if (!ctx || !gtx) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

  // Performance: none of this is on screen until the visitor nears the contact sheet,
  // so the map is built once the page is idle after load, or as the section comes
  // within a screen and a half, whichever is first. Until then the static SVG map
  // in the page stands in, exactly as it does when the canvas is unavailable.
  let built = false;
  const near = new IntersectionObserver(entries => { if (entries[0].isIntersecting) build(); }, { rootMargin: '150% 0px' });
  near.observe(stage);
  const idle = window.requestIdleCallback || (fn => setTimeout(fn, 300));
  addEventListener('load', () => idle(build, { timeout: 4000 }), { once: true });

  function build() {
    if (built) return;
    built = true;
    near.disconnect();

    /* ---------------------------------------------------------------- data */
    const STATES = 'M637,350 663,347 674,386 679,394 678,396 680,397 678,399 677,405 679,411 679,416 681,421 640,425 640,427 643,431 643,434 645,435 642,438 640,439 636,436 635,432 634,431 632,438 628,438 625,409 626,353 624,351Z M206,538 210,542 211,550 208,548 208,550 206,546 207,545Z M204,534 204,533 207,534 209,537 205,538Z M204,537 204,534 205,537 204,541Z M202,539 199,535 199,530 201,531Z M201,525 204,528 205,531 202,533 201,523Z M196,525 200,526 201,530 198,529 197,531 195,527Z M154,438 165,440 169,439 178,443 178,510 185,509 185,511 191,520 199,513 207,525 212,536 218,540 217,549 215,550 216,546 213,546 212,543 211,544 211,541 209,539 210,536 206,532 205,528 200,523 199,518 200,525 194,519 197,524 195,525 183,516 184,512 181,514 173,511 168,512 161,508 158,510 158,509 160,508 157,504 153,506 152,505 153,512 148,512 140,518 139,516 142,514 139,514 141,507 147,505 143,503 138,507 135,514 131,517 130,519 134,520 131,525 123,531 122,534 115,537 115,541 111,542 111,544 110,542 105,545 103,544 102,547 99,546 99,548 98,547 98,550 91,552 93,549 97,549 103,542 106,541 106,543 108,542 108,539 114,535 120,521 120,520 115,522 114,520 113,524 108,519 103,522 103,516 101,511 94,513 90,508 90,504 87,501 93,489 98,490 101,487 105,487 106,484 104,479 106,479 105,477 99,481 96,479 91,480 86,479 85,474 80,472 93,465 95,465 95,468 102,469 105,466 102,466 100,463 101,462 103,466 103,462 95,461 94,457 85,452 86,448 95,447 102,438 106,438 110,434 116,434 122,430 125,432 124,434 127,432 130,434 137,434 137,436 141,437 148,436Z M135,526 134,526 136,522 138,525Z M131,530 131,528 133,528 134,526 138,529 131,535 128,532 130,529Z M86,509 88,510 87,514 82,511Z M86,555 85,557 87,557 81,561 84,558 83,556Z M77,561 80,559 77,563Z M66,485 72,485 77,488 74,491 69,487 66,488Z M57,568 58,567 58,569 55,569Z M49,571 48,572 48,570Z M10,562 4,564 5,562Z M314,305 299,410 267,406 213,374 215,370 219,370 220,368 220,365 218,364 218,357 222,355 223,348 225,345 228,344 230,342 228,339 225,330 227,326 228,307 233,308 235,310 236,310 238,308 241,293Z M529,327 593,325 594,328 590,334 600,334 600,337 597,338 597,341 594,345 595,349 594,352 592,353 593,355 591,356 590,359 588,360 589,364 586,365 586,367 583,370 584,372 582,375 580,381 582,383 581,385 582,389 581,391 536,393 536,383 534,382 531,383 529,381 530,348 527,327Z M136,170 179,182 165,237 225,328 225,330 228,339 230,342 228,344 225,345 223,348 222,355 218,357 218,364 220,365 220,368 219,370 178,365 177,362 177,354 176,350 167,339 166,340 164,339 164,337 163,333 159,333 153,328 153,326 150,322 145,321 141,319 136,318 134,315 137,306 134,302 135,298 133,298 132,294 130,293 127,281 125,278 126,272 127,273 129,270 128,266 125,266 122,260 123,257 122,254 123,249 126,250 127,243 126,244 124,247 121,247 119,243 120,239 118,235 116,232 113,223 114,222 114,215 116,212 116,207 114,201 111,197 112,194 117,187 122,177 122,172 121,170 123,166Z M340,232 370,236 421,240 417,315 346,309 314,305 324,230Z M819,185 836,181 839,192 838,194 831,197 824,198 822,202 816,206 814,204 817,201 816,200 813,186Z M796,233 794,237 795,240 798,243 799,247 804,251 805,251 807,257 798,259 791,236 793,234Z M777,253 779,255 778,257 776,254Z M673,422 681,421 684,426 726,423 728,427 730,426 730,422 729,419 730,417 738,418 744,435 750,446 760,457 759,459 760,464 773,487 774,506 773,507 772,512 773,513 770,517 768,517 760,520 758,518 759,516 754,508 750,507 748,508 744,501 740,497 739,494 739,490 737,490 738,492 736,493 727,482 731,474 728,474 726,477 723,474 725,463 724,455 722,453 721,450 718,450 713,446 710,445 710,442 707,441 705,439 699,435 693,437 694,440 692,439 686,444 679,445 679,443 677,441 668,436 662,435 656,435 642,438 645,435 643,434 643,431 640,427 640,425Z M701,342 698,347 698,349 704,352 705,351 712,361 716,363 718,366 723,368 723,371 726,374 731,376 733,383 735,384 739,388 739,391 743,392 740,399 739,409 738,410 738,418 730,417 729,419 730,422 730,426 728,427 726,423 684,426 679,416 679,411 677,405 678,399 680,397 678,396 679,394 674,386 663,347Z M301,564 299,563 298,557 300,554 299,552 304,554 308,559 302,562Z M293,545 294,546 296,546 298,547 298,549 295,549 294,547 293,546Z M290,544 287,545 288,544Z M282,539 283,543 281,543 280,540Z M270,534 271,535 271,537 270,538 267,537 267,535Z M259,67 255,85 258,91 257,96 261,100 265,107 265,110 268,112 268,113 272,114 267,125 268,128 265,129 266,131 265,133 267,136 273,132 275,134 275,140 277,145 277,149 278,151 281,151 281,158 282,159 284,157 288,158 291,157 293,158 296,158 297,159 300,159 303,155 307,161 300,207 259,200 219,192 226,158 229,153 228,151 226,150 226,147 230,141 231,141 233,139 233,137 241,127 240,124 237,122 236,112 247,64Z M579,212 618,210 618,213 623,224 627,268 626,272 628,276 628,279 624,288 623,289 623,291 622,292 622,298 621,301 622,304 616,306 616,308 618,311 616,312 610,310 609,310 607,314 607,314 605,314 601,309 602,308 601,302 596,298 594,298 588,292 588,289 591,280 585,279 584,280 583,279 581,273 572,265 569,255 571,249 574,247 575,244 576,242 577,239 574,236 575,233 580,232 584,229 585,226 586,225 586,219 583,217 582,215Z M644,221 660,219 666,269 665,270 667,275 664,275 662,277 658,277 659,280 656,282 656,285 653,286 653,291 651,292 648,291 647,289 644,291 644,293 641,294 640,293 636,295 635,297 632,294 630,295 628,294 627,296 624,296 622,298 622,292 623,291 623,289 624,288 628,279 628,276 626,272 627,268 623,224 625,225 629,225 633,222Z M568,194 570,194 571,197 573,198 571,201 573,208 578,210 583,217 586,219 587,221 586,225 585,226 584,229 580,232 575,233 574,236 577,239 576,242 575,244 574,247 571,249 571,253 569,252 566,248 545,250 509,250 508,248 508,243 507,239 507,234 505,232 505,227 504,224 502,223 500,214 497,210 500,203 498,201 498,196Z M422,259 516,261 517,263 522,264 519,270 523,276 526,277 526,318 446,317 417,315 420,259Z M680,273 684,276 686,274 691,275 694,272 696,275 697,275 700,277 700,283 702,286 706,291 711,293 706,298 701,302 701,303 699,305 699,307 697,308 696,310 688,314 627,320 623,319 624,322 604,324 604,322 607,322 607,314 607,314 609,310 610,310 616,312 618,311 616,308 616,306 622,304 621,301 624,296 627,296 628,294 630,295 632,294 635,297 636,295 640,293 641,294 644,293 644,291 647,289 648,291 651,292 653,291 653,286 656,285 656,282 659,280 658,277 662,277 664,275 667,275 665,270 666,269 672,268 675,273Z M543,392 581,391 583,393 582,394 582,398 584,400 585,406 583,410 580,413 579,417 577,417 577,424 575,424 577,428 576,429 606,427 605,434 607,438 608,441 610,442 606,445 606,447 609,448 611,445 615,448 614,450 613,451 609,451 609,452 608,455 612,457 617,458 619,460 620,461 618,464 615,463 612,460 606,459 606,456 603,457 603,460 602,462 600,463 598,460 595,460 593,463 591,464 586,462 584,458 580,456 579,457 577,453 573,453 573,451 568,453 569,455 566,457 561,456 551,453 541,455 540,453 543,446 542,443 543,441 542,438 546,431 545,427 541,420 540,416 537,412 536,393Z M845,158 840,154 829,119 834,115 833,114 836,109 835,108 837,106 835,103 835,98 837,96 836,90 842,74 844,74 845,77 847,78 854,72 861,76 869,101 873,100 873,103 875,104 875,106 877,109 880,107 884,113 882,117 880,116 880,118 878,118 878,120 876,121 873,126 871,123 870,123 871,126 869,128 867,126 866,128 863,129 862,126 861,127 861,129 861,134 861,135 860,137 857,137 856,140 854,141 853,143 851,143 850,142 848,146 849,147 847,149 848,150 846,153Z M740,246 791,236 798,259 807,257 806,266 797,270 797,267 795,266 797,264 794,262 793,263 790,263 789,260 790,260 789,254 787,248 788,244 790,243 790,240 788,240 788,242 785,245 784,248 785,253 784,256 786,260 788,263 789,265 790,267 790,268 786,266 781,266 779,263 777,265 775,263 779,255 777,253 776,254 771,253 770,250 768,249 766,249 763,244 761,245 758,243 757,245 755,245 755,247 750,247 748,250 746,250 741,256Z M843,162 845,162 846,165 846,168 845,171 845,174 848,173 854,180 858,181 862,178 861,181 856,185 853,186 851,184 847,188 845,185 843,184 841,180 813,186 813,173 839,167Z M679,217 661,220 660,219 633,222 635,219 638,212 639,203 638,198 633,187 634,183 633,178 635,173 635,167 637,165 637,162 640,161 642,157 643,164 644,164 646,161 645,155 646,154 650,152 648,148 650,145 653,144 656,146 660,146 661,148 670,150 672,154 671,156 674,161 674,168 672,171 672,174 669,176 667,180 668,182 672,183 676,175 680,173 683,174 685,176 690,192 690,199 687,200 687,198 686,199 685,205 682,207 682,212 679,216Z M643,146 643,148 641,149 642,146Z M617,161 614,159 615,156 612,156 613,150 609,146 603,144 601,145 596,143 582,140 580,137 578,136 583,134 585,131 590,130 594,127 596,127 602,119 605,118 608,119 603,127 603,130 605,127 610,127 613,129 617,134 619,134 622,133 623,134 626,135 632,130 641,129 646,126 647,132 650,132 652,131 653,132 655,130 659,129 659,136 662,138 664,139 664,137 667,136 668,138 667,140 660,139 657,141 653,139 652,141 653,143 648,140 642,139 640,142 633,143 632,144 632,146 628,148 628,146 626,145 625,148 622,148 621,150Z M597,109 592,112 592,110 600,105 598,108Z M557,134 556,134 554,135 554,146 550,149 547,153 547,156 548,156 550,158 549,161 548,171 552,175 555,175 556,177 560,179 561,181 567,185 570,189 570,194 500,195 500,162 497,160 495,156 498,152 498,142 497,141 496,136 495,119 492,109 491,101 492,99 491,93 517,93 516,86 519,86 521,87 522,97 524,98 528,98 528,99 533,100 534,102 538,101 538,100 541,99 544,99 547,101 548,103 550,102 552,107 552,105 555,104 556,106 560,107 560,108 562,109 566,109 571,105 572,108 580,107 583,109 586,109 582,112 573,117 556,133Z M620,351 624,351 626,353 625,409 628,438 627,439 623,439 621,437 610,442 608,441 607,438 605,434 606,427 576,429 577,428 575,424 577,424 577,417 579,417 580,413 583,410 585,406 584,400 582,398 582,394 583,393 581,391 582,389 581,385 582,383 580,381 582,375 584,372 583,370 586,367 586,365 589,364 588,360 590,359 591,356 593,355 592,353Z M565,249 566,248 569,252 571,253 569,255 570,259 572,265 581,273 583,279 584,280 585,279 591,280 588,289 588,292 594,298 596,298 601,302 602,308 601,309 605,314 607,314 607,322 604,322 604,324 602,324 602,329 600,334 590,334 594,328 593,325 527,327 526,277 523,276 519,270 522,264 517,263 509,250 525,250Z M406,89 400,163 334,155 308,152 307,161 303,155 300,159 297,159 296,158 293,158 291,157 288,158 284,157 282,159 281,158 281,151 278,151 277,149 277,145 275,140 275,134 273,132 267,136 265,133 266,131 265,129 268,128 267,125 272,114 268,113 268,112 265,110 265,107 261,100 257,96 258,91 255,85 259,67 315,77 340,81Z M407,201 472,204 479,209 481,207 489,208 497,211 497,214 500,214 502,223 504,224 505,227 505,232 507,234 507,239 508,243 508,248 516,261 420,259 421,240 394,238 397,200Z M219,192 259,200 238,308 236,310 235,310 233,308 228,307 227,326 225,328 165,237 179,182Z M829,119 840,154 845,158 845,162 843,162 840,165 839,167 824,170 822,169 822,167 823,165 821,155 823,144 822,140 826,137 827,134 825,131 826,127 826,121 829,120Z M807,205 812,207 812,212 810,214 809,217 813,218 815,230 808,246 806,244 802,243 796,240 795,237 796,233 800,231 800,230 803,226 804,224 799,221 798,219 796,219 796,216 797,213 795,211 800,203Z M338,308 403,314 395,408 339,403 338,404 340,407 314,404 312,412 299,410 314,305Z M802,132 803,139 805,142 805,150 807,154 807,156 810,158 813,173 813,186 816,200 817,201 814,204 816,206 822,206 823,205 830,202 833,198 834,200 837,201 823,211 814,215 812,212 812,207 800,203 799,201 797,202 794,199 793,196 788,193 729,205 728,200 735,193 736,190 738,188 737,185 736,185 734,180 741,176 751,175 754,176 762,174 765,172 768,168 770,167 769,162 770,159 767,158 767,155 771,151 778,140 783,136Z M728,309 750,305 803,295 806,302 802,302 796,306 793,307 794,309 802,306 804,307 807,306 809,310 808,312 806,313 804,318 799,319 799,323 801,325 803,326 801,332 798,331 791,335 786,339 783,345 782,351 779,350 773,353 753,338 736,340 736,338 733,336 732,337 731,335 713,337 701,342 683,345 683,340 686,340 686,336 690,333 694,333 697,329 701,328 705,321 706,323 711,319 714,319 715,315 718,314 718,310Z M491,93 492,99 491,101 492,109 495,119 496,136 497,141 498,142 499,150 401,145 406,89Z M718,207 723,232 721,233 722,238 721,250 716,256 715,258 713,257 712,259 710,260 709,263 710,266 708,267 706,265 704,270 705,273 703,274 703,276 700,277 697,275 696,275 694,272 691,275 686,274 684,276 680,273 675,273 672,268 666,269 661,220 679,217 687,220 688,219 693,222 699,219 703,218 712,210Z M446,317 526,318 527,327 530,348 529,381 523,379 522,377 518,375 517,377 513,377 512,376 509,377 507,376 504,377 501,380 499,379 496,377 493,377 492,375 488,379 487,377 485,378 480,374 477,377 476,374 474,374 473,372 470,371 468,373 467,371 457,370 456,366 449,366 446,362 445,362 447,326 402,323 403,314Z M158,95 159,95 162,98 162,101 161,106 167,110 173,109 177,109 181,111 181,113 188,112 190,113 194,114 197,113 208,114 210,113 236,119 237,122 240,124 241,127 233,137 233,139 231,141 230,141 226,147 226,150 228,151 229,153 226,158 219,192 165,179 123,166 122,164 124,154 123,150 133,134 143,111 147,97 149,94 155,93 156,95Z M728,200 729,205 788,193 793,196 794,199 797,202 799,201 800,203 795,211 797,213 796,216 796,219 798,219 799,221 804,224 803,226 800,230 800,231 796,233 793,234 791,236 725,249 718,207Z M845,185 847,188 845,189Z M839,180 841,180 843,184 845,185 843,185 843,192 838,194 839,192 836,181Z M706,340 713,337 731,335 732,337 733,336 736,338 736,340 753,338 773,353 771,354 768,358 766,363 766,367 764,370 760,371 760,373 755,379 752,381 743,392 739,391 739,388 735,384 733,383 731,376 726,374 723,371 723,368 718,366 716,363 712,361 705,351 704,352 698,349 698,347 701,342Z M401,145 499,150 498,152 495,156 497,160 500,162 500,195 498,196 498,201 500,203 497,210 500,214 497,214 497,211 489,208 481,207 479,209 472,204 397,200Z M624,322 623,319 627,320 676,315 718,310 718,314 715,315 714,319 711,319 706,323 705,321 701,328 697,329 694,333 690,333 686,336 686,340 683,340 683,345 592,353 594,352 595,349 594,345 597,341 597,338 600,337 600,334 602,329 602,324Z M420,325 447,326 445,362 446,362 449,366 456,366 457,370 467,371 468,373 470,371 473,372 474,374 476,374 477,377 480,374 485,378 487,377 488,379 492,375 493,377 496,377 499,379 501,380 504,377 507,376 509,377 512,376 513,377 517,377 518,375 522,377 523,379 529,381 531,383 534,382 536,383 537,412 540,416 541,420 545,427 546,431 542,438 543,441 542,443 543,446 540,453 541,455 530,458 527,456 526,453 524,455 523,455 522,458 524,459 524,462 516,471 506,475 505,475 502,476 502,475 498,476 496,473 495,474 499,479 496,480 493,479 493,482 489,486 485,492 483,499 481,498 480,501 482,500 481,505 480,505 480,508 481,510 482,515 484,517 485,524 480,526 478,523 469,522 464,519 461,519 453,513 451,507 448,504 448,495 446,492 444,492 442,489 441,486 435,480 434,474 430,468 430,464 424,457 421,456 418,452 407,450 404,448 403,450 399,451 395,454 393,460 392,460 390,464 387,464 374,455 372,453 368,450 366,444 366,440 364,436 363,432 362,430 356,426 348,416 344,413 342,408 338,404 339,403 395,408 401,323Z M284,205 300,207 297,226 324,230 314,305 241,293 259,200Z M825,126 826,127 825,131 827,134 826,137 822,140 823,144 821,155 823,165 822,167 822,169 824,170 813,173 810,158 807,156 807,154 805,150 805,142 803,139 802,132Z M804,266 806,266 805,269 803,271 801,283 799,285 798,282 798,276 800,268Z M757,248 765,253 766,249 768,249 770,250 771,253 776,254 778,257 775,264 776,266 779,265 781,267 786,268 788,270 792,271 792,277 794,280 793,283 793,285 795,286 793,289 790,287 789,288 792,289 800,288 803,295 750,305 689,314 696,310 697,308 699,307 699,305 701,303 701,302 706,298 711,293 711,294 713,297 716,298 718,298 720,295 723,297 726,295 732,290 733,291 735,289 735,286 741,272 741,268 744,270 747,270 750,261 752,262 757,254Z M247,64 236,112 237,116 236,119 210,113 208,114 197,113 194,114 190,113 188,112 181,113 181,111 177,109 173,109 167,110 161,106 162,101 162,98 159,95 156,95 155,93 152,91 150,92 148,89 150,87 152,86 150,82 152,63 150,60 151,54 153,51 159,57 166,60 169,60 170,62 173,63 174,67 176,67 174,78 175,78 175,73 177,69 180,66 179,64 180,52 179,51 177,48 178,47Z M175,59 177,59 176,62 174,60Z M173,53 175,51 176,54 175,57 172,55Z M723,232 725,249 740,246 741,256 746,250 748,250 750,247 755,247 755,245 757,245 758,243 761,245 763,244 766,249 765,253 757,248 757,254 752,262 750,261 747,270 744,270 741,268 741,272 735,286 735,289 733,291 732,290 726,295 723,297 720,295 718,298 716,298 713,297 711,294 711,293 706,291 702,286 700,283 700,277 703,276 703,274 705,273 704,270 706,265 708,267 710,266 709,263 710,260 712,259 713,257 715,258 716,256 721,250 722,238 721,233Z M578,136 580,137 582,140 596,143 601,145 603,144 609,146 613,150 612,156 615,156 614,159 617,161 616,163 614,164 611,171 613,171 617,165 619,164 621,159 624,158 624,160 619,171 619,178 618,179 617,184 617,187 615,196 616,200 618,204 618,210 579,212 578,210 573,208 571,201 573,198 571,197 570,189 567,185 561,181 560,179 556,177 555,175 552,175 548,171 549,161 550,158 548,156 547,156 547,153 550,149 554,146 554,135 556,134 560,135 572,129 573,130 572,133Z M334,155 400,163 394,238 340,232 297,226 308,152Z';
    const HQ = [589.7, 279.7];
    const ORIGINS = [[177,73],[138,253],[168,333],[379,261],[479,444],[542,167],[622,222],[684,369],[745,459],[778,255],[844,173],[284,229]];
    const DOT = 9;                  // dot-matrix pitch, as in the SVG pattern
    const BEAM = 118;               // headquarters beacon height, map units
    const DEG = Math.PI / 180;

    const polys = STATES.split('Z').map(s => s.replace('M', '').trim()).filter(Boolean)
      .map(s => s.split(/\s+/).map(p => p.split(',').map(Number)));
    // Alaska and Hawaii are insets; on the table they tuck in under the Southwest.
    for (const p of polys) {
      let x1 = -1e9, y0 = 1e9;
      for (const [x, y] of p) { x1 = Math.max(x1, x); y0 = Math.min(y0, y); }
      if (y0 < 420 || x1 > 330) continue;
      const dx = x1 < 230 ? 84 : 66;
      for (const q of p) { q[0] += dx; q[1] -= 6; }
    }

    // Edges two states share are interior borders; the rest is coast and frontier.
    const key = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? a + '|' + b : b + '|' + a;
    const count = new Map();
    for (const p of polys) for (let i = 0; i < p.length; i++) {
      const k = key(p[i], p[(i + 1) % p.length]);
      count.set(k, (count.get(k) || 0) + 1);
    }
    const outline = [], inner = [], drawn = new Set();
    for (const p of polys) {
      let run = null, kind = null;
      for (let i = 0; i <= p.length; i++) {
        const a = p[i % p.length], b = p[(i + 1) % p.length];
        if (i === p.length) { if (run) (kind ? outline : inner).push(run); break; }
        const k = key(a, b), shared = count.get(k) > 1;
        if (shared && drawn.has(k)) { if (run) (kind ? outline : inner).push(run); run = null; continue; }
        drawn.add(k);
        const isOuter = !shared;
        if (!run || kind !== isOuter) { if (run) (kind ? outline : inner).push(run); run = [a]; kind = isOuter; }
        run.push(b);
      }
    }
    // the table turns about the middle of the land
    let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9;
    for (const p of polys) for (const [x, y] of p) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, y); bz1 = Math.max(bz1, y); }
    const CX = (bx0 + bx1) / 2, CZ = (bz0 + bz1) / 2;
    const toWorld = line => line.map(([x, y]) => [x - CX, y - CZ]);
    const outlineW = outline.map(toWorld), innerW = inner.map(toWorld), polysW = polys.map(toWorld);

    // Land dots: the SVG's 9-unit pattern, kept where it falls inside a state.
    function inside(x, y, p) {
      let c = false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [xi, yi] = p[i], [xj, yj] = p[j];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
      }
      return c;
    }
    const boxes = polys.map(p => {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const [x, y] of p) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      return [x0, y0, x1, y1];
    });
    const dots = [];
    for (let y = 3; y < 610; y += DOT) for (let x = 3; x < 1024; x += DOT) {
      for (let i = 0; i < polys.length; i++) {
        const b = boxes[i];
        if (x < b[0] || x > b[2] || y < b[1] || y > b[3] || !inside(x, y, polys[i])) continue;
        dots.push([x - CX, y - CZ, Math.hypot(x - HQ[0], y - HQ[1])]);
        break;
      }
    }
    const hq = [HQ[0] - CX, HQ[1] - CZ];
    const arcs = ORIGINS.map(([x, y], i) => {
      const o = [x - CX, y - CZ], len = Math.hypot(hq[0] - o[0], hq[1] - o[1]);
      return {
        o, len, h: Math.min(178, Math.max(34, len * 0.36)),
        start: 0.75 + i * 0.085,              // draw-on stagger after the reveal
        period: 3.4 + ((i * 7) % 12) * 0.19,  // each line keeps its own rhythm
        phase: (i * 0.37) % 1,
        last: 0,
        landed: true
      };
    });
    const arcPoint = (a, t, out) => {
      out[0] = a.o[0] + (hq[0] - a.o[0]) * t;
      out[2] = a.o[1] + (hq[1] - a.o[1]) * t;
      out[1] = a.h * 4 * t * (1 - t);
      return out;
    };

    /* -------------------------------------------------------------- camera */
    const view = { pitch: 52 * DEG, yaw: 0, dist: 1650, scale: 1, ox: 0, oy: 0, cp: 0, sp: 0, cy: 1, sy: 0 };
    function pose(pitch, yaw) {
      view.pitch = pitch; view.yaw = yaw;
      view.cp = Math.cos(pitch); view.sp = Math.sin(pitch);
      view.cy = Math.cos(yaw); view.sy = Math.sin(yaw);
    }
    const P = { x: 0, y: 0, k: 1 };
    function project(X, Y, Z) {
      const x1 = X * view.cy - Z * view.sy;
      const z1 = X * view.sy + Z * view.cy;
      const down = z1 * view.cp - Y * view.sp;
      const depth = z1 * view.sp + Y * view.cp;
      const k = view.scale * view.dist / (view.dist - depth);
      P.x = view.ox + x1 * k; P.y = view.oy + down * k; P.k = k;
      return P;
    }

    let W = 0, H = 0, dpr = 1, rest = 52 * DEG, small = false;
    function fit() {
      const box = stage.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = Math.max(1, Math.round(box.width * dpr));
      H = Math.max(1, Math.round(box.height * dpr));
      canvas.width = ground.width = W; canvas.height = ground.height = H;
      small = box.width < 620;
      rest = (small ? 43 : 52) * DEG;
      pose(rest, 0);
      view.scale = 1; view.ox = 0; view.oy = 0;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      const grow = () => { x0 = Math.min(x0, P.x); x1 = Math.max(x1, P.x); y0 = Math.min(y0, P.y); y1 = Math.max(y1, P.y); };
      for (const p of polysW) for (const [x, z] of p) { project(x, 0, z); grow(); }
      const q = [0, 0, 0];
      for (const a of arcs) { project(...arcPoint(a, 0.5, q)); grow(); }
      project(hq[0], BEAM + 34, hq[1]); grow();
      // beside the contact details (map left, info right) the table fills its column
      const split = !small && innerWidth >= 1200 && !!figure.closest('.contact__layout');
      const availW = W * (small ? 0.97 : split ? 0.95 : box.width < 980 ? 0.9 : 0.72);
      const availH = H * (small ? 0.78 : 0.8);
      view.scale = Math.min(availW / (x1 - x0), availH / (y1 - y0));
      view.ox = W / 2 - view.scale * (x0 + x1) / 2;
      view.oy = H / 2 - view.scale * (y0 + y1) / 2 - H * (small ? 0.0 : 0.01);
      groundKey = ''; tagWidth = 0;
    }

    /* ------------------------------------------------------------- sprites */
    function sprite(size, stops) {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d'), grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      for (const [o, col] of stops) grad.addColorStop(o, col);
      g.fillStyle = grad; g.fillRect(0, 0, size, size);
      return c;
    }
    const glowRose = sprite(64, [[0, 'rgba(255,150,165,1)'], [0.18, 'rgba(255,92,118,.75)'], [0.5, 'rgba(239,42,72,.16)'], [1, 'rgba(239,42,72,0)']]);
    const glowWhite = sprite(64, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,215,222,.55)'], [1, 'rgba(255,120,140,0)']]);
    const glowCool = sprite(64, [[0, 'rgba(200,220,255,.9)'], [0.3, 'rgba(136,179,217,.3)'], [1, 'rgba(136,179,217,0)']]);

    /* --------------------------------------------------------------- state */
    let revealAt = -1, clock = 0, last = 0, running = false, visible = false, raf = 0;
    let groundKey = '', tagWidth = 0;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let arrival = 1, arrivalEased = 1;
    const hits = [];
    let burst = -10;   // clock time of the last 'call' pulse
    const still = () => motion.matches;

    const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

    /* -------------------------------------------------------------- ground */
    function drawGround(t) {
      const g = gtx;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      const reveal = still() ? 99 : t;

      // floor grid, the site's 52-unit blueprint ruling
      g.lineWidth = Math.max(1, dpr * 0.8);
      g.strokeStyle = 'rgba(131,169,219,.12)';
      g.beginPath();
      for (let x = -936; x <= 936; x += 52) { project(x, 0, -572); g.moveTo(P.x, P.y); project(x, 0, 676); g.lineTo(P.x, P.y); }
      for (let z = -572; z <= 676; z += 52) { project(-936, 0, z); g.moveTo(P.x, P.y); project(936, 0, z); g.lineTo(P.x, P.y); }
      g.stroke();

      // land
      const land = smooth(0, 0.9, reveal);
      project(hq[0], 0, hq[1]);
      const glow = g.createRadialGradient(P.x, P.y, 0, P.x, P.y, W * 0.5);
      glow.addColorStop(0, 'rgba(44,78,128,' + (0.92 * land) + ')');
      glow.addColorStop(0.55, 'rgba(24,45,80,' + (0.86 * land) + ')');
      glow.addColorStop(1, 'rgba(14,30,55,' + (0.8 * land) + ')');
      g.fillStyle = glow;
      g.beginPath();
      for (const p of polysW) {
        for (let i = 0; i < p.length; i++) { project(p[i][0], 0, p[i][1]); i ? g.lineTo(P.x, P.y) : g.moveTo(P.x, P.y); }
        g.closePath();
      }
      g.fill();

      // dot matrix, swept outward from Alton on arrival
      const front = ease(reveal / 1.6) * 980;
      const buckets = 9, paths = [];
      for (let i = 0; i < buckets; i++) paths.push(new Path2D());
      const hot = [];
      for (const d of dots) {
        const lag = front - d[2];
        if (lag <= 0) continue;
        const on = Math.min(1, lag / 70);
        const heat = Math.max(0, 1 - d[2] / 420);
        const a = on * (0.34 + 0.4 * heat);
        project(d[0], 0, d[1]);
        const s = Math.max(0.9 * dpr, 1.7 * P.k);
        const b = Math.min(buckets - 1, Math.floor(a * buckets));
        paths[b].rect(P.x - s / 2, P.y - s / 2, s, s);
        if (lag < 90 && front < 960) hot.push(P.x, P.y, s, 1 - lag / 90);
      }
      for (let i = 0; i < buckets; i++) {
        g.fillStyle = 'rgba(136,179,217,' + ((i + 0.5) / buckets).toFixed(3) + ')';
        g.fill(paths[i]);
      }
      if (hot.length) {
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < hot.length; i += 4) {
          g.globalAlpha = hot[i + 3] * 0.9;
          g.fillStyle = '#e8f1ff';
          const s = hot[i + 2] * 1.25;
          g.fillRect(hot[i] - s / 2, hot[i + 1] - s / 2, s, s);
        }
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
      }

      // state lines: interior borders quiet, coast and frontier brighter
      const lines = smooth(0.25, 1.3, reveal);
      // concentric blueprint range circles centered on Alton HQ
      if (lines > 0.02) {
        g.save();
        g.setLineDash([3 * dpr, 7 * dpr]);
        g.lineWidth = Math.max(1, dpr * 0.85);
        for (const [rad, alpha] of [[125, 0.2], [250, 0.14], [385, 0.09]]) {
          g.strokeStyle = 'rgba(155,188,232,' + (alpha * lines).toFixed(3) + ')';
          g.beginPath();
          for (let i = 0; i <= 64; i++) {
            const ang = (i / 64) * Math.PI * 2;
            project(hq[0] + Math.cos(ang) * rad, 0, hq[1] + Math.sin(ang) * rad);
            i ? g.lineTo(P.x, P.y) : g.moveTo(P.x, P.y);
          }
          g.stroke();
        }
        g.restore();
      }
      g.lineJoin = 'round';
      g.lineWidth = Math.max(1, dpr * 0.9);
      g.strokeStyle = 'rgba(112,146,196,' + (0.42 * lines) + ')';
      g.beginPath();
      for (const l of innerW) for (let i = 0; i < l.length; i++) { project(l[i][0], 0, l[i][1]); i ? g.lineTo(P.x, P.y) : g.moveTo(P.x, P.y); }
      g.stroke();
      g.lineWidth = Math.max(1, dpr * 1.25);
      g.strokeStyle = 'rgba(160,190,232,' + (0.7 * lines) + ')';
      g.beginPath();
      for (const l of outlineW) for (let i = 0; i < l.length; i++) { project(l[i][0], 0, l[i][1]); i ? g.lineTo(P.x, P.y) : g.moveTo(P.x, P.y); }
      g.stroke();

      // where each line will land: a dashed trace across the plain
      const q = [0, 0, 0];
      g.setLineDash([2 * dpr, 5 * dpr]);
      g.lineWidth = Math.max(1, dpr);
      for (const a of arcs) {
        const k = still() ? 1 : ease((reveal - a.start) / 1.15);
        if (k <= 0) continue;
        g.strokeStyle = 'rgba(240,89,112,' + (0.26 * k) + ')';
        g.beginPath();
        for (let i = 0; i <= 24; i++) {
          arcPoint(a, (i / 24) * k, q);
          project(q[0], 0, q[2]);
          i ? g.lineTo(P.x, P.y) : g.moveTo(P.x, P.y);
        }
        g.stroke();
      }
      g.setLineDash([]);

    }

    /* ---------------------------------------------------------------- frame */
    function ring(r, alpha, width, color) {
      ctx.strokeStyle = color.replace('A', alpha.toFixed(3));
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        project(hq[0] + Math.cos(a) * r, 0, hq[1] + Math.sin(a) * r);
        i ? ctx.lineTo(P.x, P.y) : ctx.moveTo(P.x, P.y);
      }
      ctx.stroke();
    }
    function blit(img, x, y, size, alpha) {
      if (alpha <= 0.002) return;
      if (small) size *= 0.72;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
    }

    const q = [0, 0, 0];
    function frame(t) {
      const reveal = still() ? 99 : t;
      const gk = [view.pitch.toFixed(4), view.yaw.toFixed(4), W, H, reveal < 4 ? reveal.toFixed(3) : 'done'].join();
      if (gk !== groundKey) { drawGround(t); groundKey = gk; }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // headquarters, on the ground
      const settle = smooth(0.2, 1.1, reveal);
      // delicate rotating radar telemetry sweep radiating across the plain from Alton
      if (!still() && settle > 0.15) {
        const ang = (t * 0.42) % (Math.PI * 2);
        const span = 0.52, rad = 385;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 5; k++) {
          const a0 = ang - span * (k / 5), a1 = ang - span * ((k + 1) / 5);
          const fade = (1 - k / 5) * 0.055 * settle;
          project(hq[0], 0, hq[1]); const ox = P.x, oy = P.y;
          project(hq[0] + Math.cos(a0) * rad, 0, hq[1] + Math.sin(a0) * rad); const x1 = P.x, y1 = P.y;
          project(hq[0] + Math.cos(a1) * rad, 0, hq[1] + Math.sin(a1) * rad); const x2 = P.x, y2 = P.y;
          const grad = ctx.createLinearGradient(ox, oy, (x1 + x2) / 2, (y1 + y2) / 2);
          grad.addColorStop(0, 'rgba(240,89,112,' + (fade * 1.4).toFixed(4) + ')');
          grad.addColorStop(0.55, 'rgba(155,188,232,' + (fade * 0.55).toFixed(4) + ')');
          grad.addColorStop(1, 'rgba(155,188,232,0)');
          ctx.fillStyle = grad;
          ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.closePath(); ctx.fill();
        }
        project(hq[0], 0, hq[1]); const lx0 = P.x, ly0 = P.y;
        project(hq[0] + Math.cos(ang) * rad, 0, hq[1] + Math.sin(ang) * rad);
        const lead = ctx.createLinearGradient(lx0, ly0, P.x, P.y);
        lead.addColorStop(0, 'rgba(255,130,150,' + (0.34 * settle).toFixed(3) + ')');
        lead.addColorStop(0.65, 'rgba(160,194,238,' + (0.14 * settle).toFixed(3) + ')');
        lead.addColorStop(1, 'rgba(160,194,238,0)');
        ctx.strokeStyle = lead; ctx.lineWidth = Math.max(1, 1.15 * dpr);
        ctx.beginPath(); ctx.moveTo(lx0, ly0); ctx.lineTo(P.x, P.y); ctx.stroke();
        ctx.restore();
      }
      ctx.lineWidth = Math.max(1, 1.6 * dpr);
      ring(14, 0.9 * settle, Math.max(1, 1.5 * dpr), 'rgba(255,99,120,A)');
      ring(22, 0.55 * settle, Math.max(1, 1.2 * dpr), 'rgba(255,99,120,A)');
      if (!still()) for (let i = 0; i < 3; i++) {
        const ph = ((t * 0.32 + i / 3) % 1);
        ring(22 + ph * 70, (1 - ph) * (1 - ph) * 0.5 * settle, Math.max(1, dpr), 'rgba(255,99,120,A)');
      }
      for (let i = hits.length - 1; i >= 0; i--) {
        const age = t - hits[i];
        if (age > 0.9) { hits.splice(i, 1); continue; }
        const e = ease(age / 0.9);
        ring(10 + e * 34, (1 - e) * 0.85, Math.max(1, 1.6 * dpr), 'rgba(255,170,182,A)');
      }

      // origins: a short stem, a cap, a pool of light
      ctx.globalCompositeOperation = 'lighter';
      for (const a of arcs) {
        const on = smooth(a.start - 0.4, a.start, reveal);
        if (on <= 0) continue;
        project(a.o[0], 0, a.o[1]);
        const bx = P.x, by = P.y, k = P.k;
        const fresh = still() ? 0 : Math.max(0, 1 - ((t - a.last) / 0.8));
        blit(glowCool, bx, by, 26 * k + fresh * 20 * k, (0.35 + fresh * 0.6) * on);
        project(a.o[0], 11, a.o[1]);
        ctx.globalAlpha = 0.85 * on;
        ctx.strokeStyle = '#b0c0df';
        ctx.lineWidth = Math.max(1, dpr);
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(P.x, P.y); ctx.stroke();
        ctx.fillStyle = fresh > 0.05 ? '#ffffff' : '#c8d6ee';
        const s = Math.max(2 * dpr, 3.2 * k);
        ctx.fillRect(P.x - s / 2, P.y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      // the lines of reach
      ctx.lineCap = 'round';
      for (const a of arcs) {
        const k = still() ? 1 : ease((reveal - a.start) / 1.15);
        if (k <= 0) continue;
        const lift = Math.max(0, 1 - (clock - burst) / 1.6);
        ctx.strokeStyle = 'rgba(240,89,112,' + Math.min(1, 0.18 + 0.5 * k + 0.35 * lift) + ')';
        ctx.lineWidth = Math.max(1, 1.35 * dpr);
        ctx.beginPath();
        const n = Math.max(6, Math.round(44 * k));
        for (let i = 0; i <= n; i++) {
          arcPoint(a, (i / n) * k, q); project(q[0], q[1], q[2]);
          i ? ctx.lineTo(P.x, P.y) : ctx.moveTo(P.x, P.y);
        }
        ctx.stroke();
        if (k < 1) {
          ctx.globalCompositeOperation = 'lighter';
          blit(glowRose, P.x, P.y, 34 * dpr, 1);
          blit(glowWhite, P.x, P.y, 10 * dpr, 1);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
        }
      }

      // the beacon over Alton
      project(hq[0], 0, hq[1]);
      const bx = P.x, by = P.y;
      project(hq[0], BEAM * (0.25 + 0.75 * ease((reveal - 0.35) / 1.2)), hq[1]);
      const tx = P.x, ty = P.y;
      if (settle > 0) {
        ctx.globalCompositeOperation = 'lighter';
        const beam = ctx.createLinearGradient(bx, by, tx, ty);
        beam.addColorStop(0, 'rgba(255,120,140,' + (0.95 * settle) + ')');
        beam.addColorStop(0.5, 'rgba(255,84,110,' + (0.35 * settle) + ')');
        beam.addColorStop(1, 'rgba(255,84,110,0)');
        ctx.strokeStyle = beam;
        ctx.lineWidth = 18 * dpr; ctx.globalAlpha = 0.14;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.lineWidth = 6 * dpr; ctx.globalAlpha = 0.3;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
        const core = ctx.createLinearGradient(bx, by, tx, ty);
        core.addColorStop(0, 'rgba(255,236,240,' + settle + ')');
        core.addColorStop(0.7, 'rgba(255,150,166,' + (0.8 * settle) + ')');
        core.addColorStop(1, 'rgba(255,120,140,' + (0.5 * settle) + ')');
        ctx.strokeStyle = core;
        ctx.lineWidth = Math.max(1, 1.7 * dpr); ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
        // a small cap where the label is pinned
        ctx.fillStyle = 'rgba(255,214,221,' + settle + ')';
        const c = 3.2 * dpr;
        ctx.beginPath(); ctx.moveTo(tx, ty - c); ctx.lineTo(tx + c, ty); ctx.lineTo(tx, ty + c); ctx.lineTo(tx - c, ty); ctx.closePath(); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }

      // traffic: a light runs each line into Alton, then the line rests
      if (!still()) {
        ctx.globalCompositeOperation = 'lighter';
        for (const a of arcs) {
          const begin = a.start + 1.15;
          if (t < begin) continue;
          const cyc = (t - begin) / a.period + a.phase;
          const n = Math.floor(cyc), f = cyc - n;
          const travel = 0.62;
          if (f < travel) {
            const head = ease(f / travel) * 0.98 + f / travel * 0.02;
            if (head < 0.04 && t - a.last > 1) a.last = t;
            const tail = Math.max(0, head - 0.2);
            const steps = 14;
            for (let i = 0; i < steps; i++) {
              const u0 = tail + (head - tail) * (i / steps), u1 = tail + (head - tail) * ((i + 1) / steps);
              arcPoint(a, u0, q); project(q[0], q[1], q[2]);
              const x0 = P.x, y0 = P.y;
              arcPoint(a, u1, q); project(q[0], q[1], q[2]);
              ctx.strokeStyle = 'rgba(255,128,148,' + (Math.pow((i + 1) / steps, 2) * 0.9).toFixed(3) + ')';
              ctx.lineWidth = Math.max(1, (0.8 + 1.6 * (i + 1) / steps) * dpr);
              ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(P.x, P.y); ctx.stroke();
            }
            blit(glowRose, P.x, P.y, 30 * dpr * P.k / view.scale * 1.1, 0.95);
            blit(glowWhite, P.x, P.y, 9 * dpr, 1);
            ctx.globalAlpha = 1;
            a.landed = false;
          } else if (!a.landed) {
            a.landed = true;
            hits.push(t);
          }
        }
        ctx.globalCompositeOperation = 'source-over';
      }

      // a call goes out: every line carries a light into Alton at once
      const since = clock - burst;
      if (!still() && since < 1.5 && t > 0) {
        ctx.globalCompositeOperation = 'lighter';
        arcs.forEach((a, i) => {
          const f = (since - (i % 4) * 0.045) / 1.05;
          if (f <= 0 || f > 1) { if (f > 1 && !a.burstLanded) { a.burstLanded = true; hits.push(t); } return; }
          a.burstLanded = false;
          const head = ease(f), tail = Math.max(0, head - 0.3);
          ctx.lineWidth = Math.max(1, 2.2 * dpr);
          for (let j = 0; j < 10; j++) {
            arcPoint(a, tail + (head - tail) * (j / 10), q); project(q[0], q[1], q[2]);
            const x0 = P.x, y0 = P.y;
            arcPoint(a, tail + (head - tail) * ((j + 1) / 10), q); project(q[0], q[1], q[2]);
            ctx.strokeStyle = 'rgba(255,190,200,' + (Math.pow((j + 1) / 10, 2) * 0.95).toFixed(3) + ')';
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(P.x, P.y); ctx.stroke();
          }
          blit(glowRose, P.x, P.y, 36 * dpr, 1);
          blit(glowWhite, P.x, P.y, 12 * dpr, 1);
          ctx.globalAlpha = 1;
        });
        ctx.globalCompositeOperation = 'source-over';
      }

      // headquarters marker
      ctx.globalCompositeOperation = 'lighter';
      blit(glowRose, bx, by, 64 * dpr, 0.9 * settle);
      blit(glowWhite, tx, ty, 22 * dpr, 0.75 * settle);
      blit(glowRose, tx, ty, 40 * dpr, 0.5 * settle);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      if (settle > 0) {
        ctx.globalAlpha = settle;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(bx, by, 4.2 * dpr, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }

      // where Alton sits on screen, for the leader line to the phone number (js/film.js)
      figure.hq = [bx / dpr, by / dpr, tx / dpr, ty / dpr];
      // the label rides the top of the beacon
      if (tag) {
        const x = (tx / dpr).toFixed(1), y = (ty / dpr).toFixed(1);
        const tr = 'translate3d(' + x + 'px,' + y + 'px,0)';
        if (tag.style.transform !== tr) tag.style.transform = tr;
        figure.classList.toggle('is-tagged', reveal > 1.25);
        // near the right edge the label hangs to the left of the beacon instead
        if (!tagWidth) tagWidth = tag.firstElementChild.offsetWidth;
        figure.classList.toggle('is-flipped', tx / dpr + 28 + tagWidth > W / dpr - 14);
      }
    }

    /* ----------------------------------------------------------------- loop */
    let stageBox = null;   // read once a frame here; the pointer handler reuses it
    function camera(dt) {
      const box = stageBox = stage.getBoundingClientRect();
      // the table lifts from a flat chart into a lit plain as it arrives
      arrival = Math.min(1, Math.max(0, (innerHeight - box.top) / (innerHeight * 0.55 + box.height * 0.5)));
      const follow = still() ? 1 : 1 - Math.exp(-dt * 6);
      arrivalEased += (arrival - arrivalEased) * follow;
      pointer.x += (pointer.tx - pointer.x) * (still() ? 1 : 1 - Math.exp(-dt * 3.2));
      pointer.y += (pointer.ty - pointer.y) * (still() ? 1 : 1 - Math.exp(-dt * 3.2));
      // settle exactly, so a resting table stops redrawing its plain
      if (Math.abs(arrival - arrivalEased) < 2e-4) arrivalEased = arrival;
      if (Math.abs(pointer.tx - pointer.x) < 2e-4) pointer.x = pointer.tx;
      if (Math.abs(pointer.ty - pointer.y) < 2e-4) pointer.y = pointer.ty;
      const a = still() ? 1 : ease(arrivalEased);
      const pitch = (16 + (rest / DEG - 16) * a) * DEG - pointer.y * 4 * DEG;
      const yaw = (-11 * (1 - a)) * DEG + pointer.x * 6 * DEG;
      pose(pitch, yaw);
    }
    function tick(now) {
      raf = 0;
      if (!running) return;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      clock += dt;
      if (revealAt < 0 && arrival > 0.35) revealAt = clock;
      camera(dt);
      frame(revealAt < 0 ? -1 : clock - revealAt);
      raf = requestAnimationFrame(tick);
    }
    function start() {
      if (still()) { camera(1); revealAt = 0; frame(99); return; }
      if (running) return;
      running = true; last = 0;
      raf = requestAnimationFrame(tick);
    }
    function stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }
    function sync() {
      if (visible && !document.hidden) start(); else stop();
    }

    try {
      fit();
      camera(1);
      frame(still() ? 99 : -1);
    } catch (err) {
      return; // keep the static map
    }
    figure.classList.add('is-live');
    stage.setAttribute('role', 'img');
    stage.setAttribute('aria-label', 'Map of the United States with lines converging on CIU headquarters in Alton, Illinois');

    new ResizeObserver(() => { fit(); if (!running) { camera(1); frame(still() ? 99 : revealAt < 0 ? -1 : clock - revealAt); } }).observe(stage);
    new IntersectionObserver(entries => { visible = entries[0].isIntersecting; sync(); }, { rootMargin: '80px 0px' }).observe(stage);
    document.addEventListener('visibilitychange', sync);
    if (document.fonts) document.fonts.ready.then(() => { tagWidth = 0; });
    motion.addEventListener('change', () => { stop(); groundKey = ''; sync(); });

    if (finePointer.matches) {
      stage.addEventListener('pointermove', e => {
        const box = stageBox || stage.getBoundingClientRect();
        pointer.tx = (e.clientX - box.left) / box.width - 0.5;
        pointer.ty = (e.clientY - box.top) / box.height - 0.5;
      }, { passive: true });
      stage.addEventListener('pointerleave', () => { pointer.tx = 0; pointer.ty = 0; });
    }

    // reaching for the phone number sends a pulse down every line
    const call = document.querySelector('.sheet__call');
    if (call) {
      const fire = () => { if (running && clock - burst > 1.6) burst = clock; };
      call.addEventListener('pointerenter', fire);
      call.addEventListener('focus', fire);
    }

    // review hook, as in the hero's ?debug mode
    if (/[?&]debug\b/.test(location.search)) {
      window.CONTACT_MAP = { frame: (t, c) => { if (c != null) clock = c; camera(1); const s = performance.now(); frame(t); return performance.now() - s; }, stop, pulse: () => { burst = clock; }, dots: dots.length };
    }
  }
})();
