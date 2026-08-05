import { describe, expect, it } from 'vitest';
import {
  getMissingProfileFields,
  isProfileComplete,
  requiresProfileCompletion
} from './profileCompletion';

const completeProfile = {
  fullName: 'Nguyễn Văn An',
  phoneNumber: '0912345678',
  birthday: '2000-01-15',
  gender: 'MALE'
};

describe('customer profile completion', () => {
  it('accepts a customer profile containing every required field', () => {
    expect(isProfileComplete(completeProfile)).toBe(true);
    expect(requiresProfileCompletion('ROLE_CUSTOMER', completeProfile)).toBe(false);
  });

  it('reports missing or invalid core fields', () => {
    expect(getMissingProfileFields({
      fullName: 'Member',
      phoneNumber: '',
      birthday: null,
      gender: null
    })).toEqual(['fullName', 'phoneNumber', 'birthday', 'gender']);
  });

  it('does not apply the customer completion rule to staff accounts', () => {
    expect(requiresProfileCompletion('EMPLOYEE', null)).toBe(false);
  });
});
