import { Controller, Post, Body } from '@nestjs/common';
import { BuyerContactService } from './buyer-contact.service';
import { ContactDto } from './dto/contact.dto';

@Controller('buyer/contact')
export class BuyerContactController {
  constructor(private readonly contact: BuyerContactService) {}

  @Post()
  async submit(@Body() dto: ContactDto) {
    return this.contact.submit(dto);
  }
}
